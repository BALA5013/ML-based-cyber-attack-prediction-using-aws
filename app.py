import json
import time
import re
from datetime import datetime, timezone
from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
import boto3

# ============================================================
# ⚠️  REPLACE THESE WITH YOUR ACTUAL AWS RESOURCE NAMES  ⚠️
# ============================================================
GENERATOR_LAMBDA_NAME = "kinesisgenerator"   # Lambda that sends 100 records
PREDICTION_LOG_GROUP  = "/aws/lambda/cyberattackpredictor"  # CloudWatch log group
AWS_REGION            = "us-east-1"
# ============================================================


app = FastAPI(title="Cyber Attack Predictor")

# Static files & templates
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

# AWS clients
lambda_client = boto3.client("lambda", region_name=AWS_REGION)
logs_client   = boto3.client("logs",   region_name=AWS_REGION)

# Store the timestamp of the last generation trigger
last_trigger_ts: int = 0


@app.get("/", response_class=HTMLResponse)
async def index(request: Request):
    return templates.TemplateResponse(request, "index.html")


@app.post("/generate")
async def generate_traffic():
    """Invoke the Kinesis generator Lambda."""
    global last_trigger_ts
    try:
        last_trigger_ts = int(datetime.now(timezone.utc).timestamp() * 1000)

        response = lambda_client.invoke(
            FunctionName=GENERATOR_LAMBDA_NAME,
            InvocationType="Event",  # async – don't wait for full execution
        )

        status = response.get("StatusCode", 0)
        if status in (200, 202):
            return JSONResponse({
                "status": "success",
                "message": "Traffic generation triggered! 100 records being sent to Kinesis.",
                "timestamp": last_trigger_ts,
            })
        else:
            return JSONResponse(
                {"status": "error", "message": f"Lambda returned status {status}"},
                status_code=500,
            )
    except Exception as e:
        return JSONResponse(
            {"status": "error", "message": str(e)},
            status_code=500,
        )


@app.get("/results")
async def get_results(timestamp: int = 0):
    """
    Fetch prediction results from CloudWatch logs.
    Looks for log lines containing 'Prediction:' and 'Mitigation:' after `timestamp`.
    """
    try:
        start_time = timestamp if timestamp else last_trigger_ts
        if not start_time:
            return JSONResponse({"status": "waiting", "results": [], "message": "No generation triggered yet."})

        # 5 sec buffer, but never go below 0
        start_time = max(start_time - 5000, 0)

        # Query CloudWatch Logs — fetch ALL log lines, parse locally
        all_events = []
        kwargs = {
            "logGroupName": PREDICTION_LOG_GROUP,
            "startTime": start_time,
            "limit": 500,
        }

        while True:
            resp = logs_client.filter_log_events(**kwargs)
            all_events.extend(resp.get("events", []))
            next_token = resp.get("nextToken")
            if not next_token:
                break
            kwargs["nextToken"] = next_token

        print(f"[DEBUG] Total events fetched: {len(all_events)}")
        if all_events:
            for e in all_events[:3]:
                print(f"[DEBUG] Sample log: {e['message'][:200]}")

        if not all_events:
            return JSONResponse({
                "status": "waiting",
                "results": [],
                "message": "Pipeline is processing… results not available yet.",
            })

        # ---- Group events by log stream (each Lambda invocation = one stream) ----
        from collections import defaultdict
        streams = defaultdict(list)
        for evt in all_events:
            streams[evt.get("logStreamName", "unknown")].append(evt)

        # ---- Parse each stream independently ----
        results = []

        for stream_name, events in streams.items():
            current_record = {}
            collecting_mitigation = False
            mitigation_lines = []

            def finalize_record():
                nonlocal current_record, collecting_mitigation, mitigation_lines
                if current_record.get("prediction"):
                    current_record["mitigation"] = "\n".join(mitigation_lines).strip()
                    results.append({
                        "prediction": current_record.get("prediction", "Unknown"),
                        "mitigation": current_record.get("mitigation", ""),
                        "input": current_record.get("input", {}),
                    })
                current_record = {}
                collecting_mitigation = False
                mitigation_lines = []

            for evt in sorted(events, key=lambda e: e["timestamp"]):
                msg = evt["message"].strip()

                if not msg or msg.startswith("START ") or msg.startswith("END ") or msg.startswith("REPORT "):
                    continue

                if "Incoming:" in msg:
                    finalize_record()
                    try:
                        payload_str = msg.split("Incoming:", 1)[1].strip()
                        incoming_data = json.loads(payload_str.replace("'", '"'))
                    except Exception:
                        incoming_data = {}
                    current_record = {"input": incoming_data}
                    continue

                if "CSV Payload:" in msg:
                    continue

                if "Prediction:" in msg and "Attack" not in msg:
                    continue

                if "Attack Type:" in msg:
                    attack = msg.split("Attack Type:", 1)[1].strip()
                    current_record["prediction"] = attack
                    continue

                if "Mitigation:" in msg:
                    collecting_mitigation = True
                    mitigation_lines.append(msg.split("Mitigation:", 1)[1].strip())
                    continue

                if collecting_mitigation:
                    mitigation_lines.append(msg)

            finalize_record()

        print(f"[DEBUG] Total events: {len(all_events)}, Streams: {len(streams)}, Parsed results: {len(results)}")

        return JSONResponse({
            "status": "success",
            "results": results,
            "count": len(results),
        })

    except logs_client.exceptions.ResourceNotFoundException:
        return JSONResponse({
            "status": "error",
            "message": f"Log group '{PREDICTION_LOG_GROUP}' not found. Check the log group name.",
            "results": [],
        }, status_code=404)
    except Exception as e:
        return JSONResponse(
            {"status": "error", "message": str(e), "results": []},
            status_code=500,
        )
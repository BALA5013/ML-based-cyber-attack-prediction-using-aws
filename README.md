# 🛡️ ML-Based Cyber Attack Prediction Using AWS

A real-time cyber attack prediction dashboard built with **FastAPI**, powered by an end-to-end AWS pipeline using **Kinesis**, **Lambda**, **SageMaker**, and **Amazon Bedrock**.

---

## 🔄 Workflow

```
┌──────────────┐     ┌──────────────┐     ┌───────────────────┐     ┌──────────────┐
│   FastAPI     │────▶│   Lambda     │────▶│  Amazon Kinesis   │────▶│   Lambda     │
│  Dashboard    │     │ (Generator)  │     │  (Data Stream)    │     │ (Predictor)  │
└──────────────┘     └──────────────┘     └───────────────────┘     └──────┬───────┘
       ▲                                                                   │
       │                                                            ┌──────▼───────┐
       │                                                            │  SageMaker   │
       │                                                            │  (ML Model)  │
       │                                                            └──────┬───────┘
       │                                                                   │
       │              ┌──────────────┐     ┌───────────────────┐    ┌──────▼───────┐
       └──────────────│  CloudWatch  │◀────│ Amazon Bedrock    │◀───│  Prediction  │
                      │    Logs      │     │ (Mitigation Tips) │    │   Result     │
                      └──────────────┘     └───────────────────┘    └──────────────┘
```

### How It Works

1. **Generate Traffic** — The user clicks "Generate Traffic" on the dashboard, which invokes the **Generator Lambda** via the FastAPI backend.
2. **Stream to Kinesis** — The Generator Lambda pushes **100 simulated network traffic records** into an **Amazon Kinesis Data Stream**.
3. **Predict Attacks** — A **Predictor Lambda** consumes records from Kinesis and sends them to a **SageMaker endpoint** running a trained ML model that classifies each record as a specific attack type (DDoS, Intrusion, Malware, etc.) or normal traffic.
4. **Generate Mitigations** — For detected attacks, the Predictor Lambda queries **Amazon Bedrock** to generate AI-powered mitigation recommendations.
5. **Log Results** — Predictions and mitigations are written to **CloudWatch Logs**.
6. **Display Results** — The FastAPI backend polls CloudWatch Logs, parses the prediction and mitigation data, and sends it back to the dashboard for real-time display.

---

## 🛠️ Tech Stack

| Layer       | Technology                          |
|-------------|-------------------------------------|
| Frontend    | HTML, CSS, JavaScript               |
| Backend     | Python, FastAPI, Jinja2             |
| ML Model    | AWS SageMaker                       |
| Gen AI      | Amazon Bedrock                      |
| Streaming   | Amazon Kinesis Data Streams         |
| Compute     | AWS Lambda                          |
| Logging     | Amazon CloudWatch Logs              |
| SDK         | Boto3 (AWS SDK for Python)          |

---

## 📋 Prerequisites

- **Python 3.9+**
- **AWS Account** with the following services configured:
  - Lambda functions (`kinesisgenerator`, `cyberattackpredictor`)
  - Kinesis Data Stream
  - SageMaker endpoint with a trained model
  - Amazon Bedrock access
  - CloudWatch log group `/aws/lambda/cyberattackpredictor`
- **AWS CLI** configured with valid credentials (`aws configure`)

---

## 🚀 Setup & Installation

### 1. Clone the Repository

```bash
git clone https://github.com/gireeswar18/ML-based-cyber-attack-prediction-using-aws.git
cd ML-based-cyber-attack-prediction-using-aws
```

### 2. Create a Virtual Environment

```bash
python -m venv .venv
```

**Activate it:**

- **Windows:**
  ```bash
  .venv\Scripts\activate
  ```
- **macOS / Linux:**
  ```bash
  source .venv/bin/activate
  ```

### 3. Install Dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure AWS Credentials

Ensure your AWS CLI is configured with credentials that have access to the required services:

```bash
aws configure
```

### 5. Update Resource Names *(if needed)*

Open `app.py` and update these constants to match your AWS resources:

```python
GENERATOR_LAMBDA_NAME = "kinesisgenerator"
PREDICTION_LOG_GROUP  = "/aws/lambda/cyberattackpredictor"
AWS_REGION            = "us-east-1"
```

### 6. Run the Application

```bash
uvicorn app:app --reload --port 8000
```

Open your browser and navigate to **http://localhost:8000**

---

## 📁 Project Structure

```
.
├── app.py                # FastAPI backend (API routes, AWS integration, log parser)
├── requirements.txt      # Python dependencies
├── templates/
│   └── index.html        # Dashboard HTML template
├── static/
│   ├── style.css         # Dashboard styling
│   └── script.js         # Frontend logic (API calls, UI updates, polling)
├── .gitignore
└── README.md
```

---

## 📡 API Endpoints

| Method | Endpoint     | Description                                        |
|--------|--------------|----------------------------------------------------|
| GET    | `/`          | Serves the dashboard UI                            |
| POST   | `/generate`  | Triggers the Generator Lambda to send 100 records  |
| GET    | `/results`   | Fetches and parses prediction results from CloudWatch |

---

## 📄 License

This project is for academic purposes as part of the **ADP (Advanced Data Processing)** course.

# RecruitAI

**An AI-assisted applicant tracking system for evaluating candidate evidence against role-specific requirements.**

[![React 18](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Vite 5](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Node.js 20.19+](https://img.shields.io/badge/Node.js-20.19%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express 5](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Google Gemini](https://img.shields.io/badge/AI-Google%20Gemini-8E75B2?logo=googlegemini&logoColor=white)](https://ai.google.dev/)

## Overview

RecruitAI helps HR teams organize applicants and assess resumes against the requirements of a specific job. It combines resume parsing, semantic skill matching, configurable scoring, and an explainable candidate review workflow.

Traditional ATS screening often relies on exact keyword matches. That can miss relevant experience when a resume uses a different term for the same skill. RecruitAI generates skill embeddings and compares them semantically, while retaining an exact-match fallback. Its scoring output also exposes configured criteria, skill matches and gaps, evidence snippets, and disqualification reasons so reviewers can examine how a result was reached.

RecruitAI is intended to support human review—not replace it with an automated hiring decision.

## Key Features

### AI Resume Intelligence

- Parse PDF resumes with Google Gemini into candidate details, normalized skills, experience, education, a summary, and skill evidence.
- Extract selectable PDF text with `pdf-parse`; when extraction fails or yields fewer than 50 characters, send the PDF to Gemini for multimodal parsing.
- Validate the parsed document as a resume with professional information before saving it as a verified candidate.
- Preserve short resume evidence quotes for detected skills and flag resumes with a wall of 40 or more disconnected skills and no supporting career context.
- Detect likely duplicate candidates for the same account by email or case-insensitive exact name match. Duplicates are flagged for review rather than silently discarded.

### Intelligent Job Benchmarking

- Build a starting role profile from up to 12 gold-standard resume PDFs, or configure requirements manually.
- Derive average experience, the most common degree and education field, and skills found in at least 25% of benchmark resumes.
- Assign benchmark skill importance based on frequency: 75% or more is Must-have, 50% or more is Important, and 25% or more is Nice-to-have.
- Configure minimum experience, education criteria, scoring weights, and skill importance for an active job.
- Keep prior scoring settings in version history and roll back to the previous saved version.

### Candidate Scoring and Explainability

- Compare job skills and candidate skills using Gemini embeddings and cosine similarity. A similarity of 0.82 or higher is considered a semantic match; exact normalized matches are also recognized.
- Calculate experience, skills, and education scores using the active job's configured criteria and weights. Criteria that are not configured are excluded from the weighted score.
- Disqualify a candidate who is missing a configured Must-have skill, regardless of the aggregate score.
- Show per-skill matches and gaps with score effects and available resume evidence. Candidate details also display the component score breakdown.
- Render a radar chart when experience, skills, degree, and education-field criteria are all configured.

### Adaptive Learning and HR Feedback

- Let each reviewer submit or update a rating from 1 to 10. The candidate's displayed aggregate rating is the average across reviewers.
- Use ratings to adjust weights for configured skills present on that candidate. The learning rate decays with sample count, and Must-have skills have a minimum weight of 80.
- Save the previous configuration before tuning and recalculate verified candidates against the updated scoring configuration.

### Candidate Management

- Review candidates in searchable list or Kanban views with score, skill, and pipeline filters and sorting by score, experience, rating, or upload date.
- Use blind-review mode to hide selected identity details in candidate views and CSV exports.
- Move candidates through New, Screening, Interview, Offer, and Rejected stages.
- View a top-10 leaderboard of verified, scored, non-disqualified candidates.
- Export the currently filtered, verified, scored candidate list as a score-ranked CSV.
- Reset the current account's candidate records and job configurations when starting over.

### Security and Authentication

- Register and sign in with username/password authentication; passwords are hashed with `bcryptjs`, and protected API routes use JWT bearer tokens.
- Use a personal Gemini API key (BYOK). The key is encrypted before it is stored and decrypted server-side when an AI request needs it.
- Scope candidate and job-configuration operations to the authenticated account.
- Process uploaded PDF bytes in Multer memory storage rather than saving the original file to the server filesystem. Parsed resume text and candidate data are stored in MongoDB.

## Screenshots

### Login

![RecruitAI login page](screenshots/Login_page.png)

### HR Dashboard

![RecruitAI HR dashboard](screenshots/Dashboard.png)

### Job Configuration

![RecruitAI job configuration](screenshots/Job_config.png)

### Candidate Details

![RecruitAI candidate details](screenshots/Candidate_data.png)

### Weight Tuning

![RecruitAI weight tuning](screenshots/Model_tune.png)

## Technology Stack

| Area | Technologies |
|---|---|
| Frontend | React 18, Vite 5, React Router, Axios, Tailwind CSS, lucide-react |
| Backend | Node.js, Express 5 |
| Database and ODM | MongoDB, Mongoose 9 |
| AI | Google Generative AI SDK (`@google/generative-ai`); Gemini parsing model `gemini-3.5-flash-lite` and embedding model `gemini-embedding-001` |
| Authentication | JSON Web Tokens (`jsonwebtoken`), `bcryptjs` password hashing |
| File processing | Multer in-memory uploads, `pdf-parse` PDF text extraction |
| Scoring | In-process Node.js scoring service, cosine similarity, weighted aggregation, SVG radar chart generation |
| Tests | Node.js built-in test runner (`node:test`) |

There is no separate Python or Flask service. Resume parsing and embedding calls use Gemini; scoring, ranking-related calculations, and weight tuning run in the Express server.

## System Architecture

```mermaid
flowchart LR
    HR[HR User]
    UI[React Frontend]
    API[REST API]
    Express[Express Backend]
    Mongo[(MongoDB)]
    Upload[Resume Upload]
    PDF[PDF Text Extraction]
    Gemini[Google Gemini Services]
    Parse[Resume Parsing]
    Embed[Skill Embeddings]
    Score[Scoring Engine]
    Rank[Candidate Ranking and Explainability]
    Feedback[HR Ratings and Feedback]
    Tune[Adaptive Skill Weight Tuning]

    HR --> UI
    UI -->|HTTPS / JSON and PDF uploads| API
    API --> Express
    Express <--> Mongo
    Express --> Upload
    Upload --> PDF
    PDF -->|Extracted text or scanned PDF| Parse
    Parse <--> Gemini
    Parse -->|Validated candidate profile| Mongo
    Express --> Embed
    Embed <--> Gemini
    Embed --> Score
    Mongo --> Score
    Score --> Rank
    Rank --> Mongo
    Rank -->|Scores, evidence, and skill gaps| Express
    Express --> API
    API --> UI
    HR -->|Candidate ratings| Feedback
    UI --> Feedback
    Feedback --> Tune
    Tune -->|Updated configuration| Mongo
    Tune -->|Recalculate verified candidates| Score
```

## How It Works

1. **Configure a role.** Create an active job profile manually or upload up to 12 benchmark resumes. Benchmark parsing derives experience, education, and frequently occurring skills.
2. **Upload a candidate PDF.** Multer holds the file in memory. `pdf-parse` extracts text when possible; empty or very short extraction triggers Gemini PDF parsing.
3. **Validate and parse.** Gemini classifies the document and extracts candidate profile fields, skill tags, and evidence. Invalid or non-professional documents are rejected rather than added as verified candidates.
4. **Create skill embeddings.** Gemini generates embeddings for candidate skills and configured job skills. Candidate profiles and job configuration data are persisted in MongoDB.
5. **Match and score.** The server compares skill embeddings with cosine similarity (threshold 0.82), with an exact skill match as a fallback. It scores only configured experience, skill, and education criteria using the active job's weights.
6. **Explain the result.** RecruitAI returns the aggregate score, component results, per-skill matches and gaps, supporting evidence where available, and any missing Must-have skills. Missing a Must-have marks the candidate as disqualified.
7. **Collect HR feedback.** Reviewers submit ratings from 1 to 10. RecruitAI averages reviewer ratings and tunes weights for skills present in the rated candidate.
8. **Recalculate and retain a rollback point.** The updated job configuration is saved with the previous version in its history, and verified candidates for that account are rescored.

## Project Structure

```text
RecruitAI/
├── client/
│   ├── public/                 Static frontend assets
│   ├── src/
│   │   ├── components/         Dashboard, candidate, upload, and UI components
│   │   ├── context/            Authentication state
│   │   ├── pages/              Login, dashboard, job setup, candidate details
│   │   ├── services/           Axios API client and endpoint helpers
│   │   └── utils/              Candidate CSV filtering and its tests
│   ├── index.html              Vite HTML entry point
│   ├── package.json            Frontend dependencies and Vite scripts
│   ├── package-lock.json       Frontend dependency lockfile
│   ├── postcss.config.js       PostCSS configuration
│   ├── vite.config.js          Vite configuration
│   └── tailwind.config.js      Tailwind CSS configuration
├── server/
│   ├── config/                 MongoDB connection
│   ├── controllers/            Authentication, candidate, job, and user handlers
│   ├── middleware/             JWT authentication middleware
│   ├── models/                 User, candidate, and job configuration schemas
│   ├── routes/                 Express API route definitions
│   ├── services/               Gemini integration, scoring, validation, recalculation
│   ├── test/                   Backend automated tests
│   ├── utils/                  PDF parsing, resume validation, encryption, responses
│   ├── app.js                  Express application and server startup
│   └── package.json            Backend dependencies and start/test scripts
├── demo_resume/                Sample PDF resumes for local experimentation
├── screenshots/                README and project screenshots
└── README.md
```

## Getting Started

### Prerequisites

- Node.js **20.19 or newer** (required by the installed Mongoose 9 dependency).
- npm.
- A reachable MongoDB instance, local or hosted.
- A Google Gemini API key, either saved to an account in the application or configured as a server fallback.

### Clone the repository

Clone [Geetanjalii-01/RecruitAI](https://github.com/Geetanjalii-01/RecruitAI.git):

```bash
git clone https://github.com/Geetanjalii-01/RecruitAI.git
```

```bash
cd RecruitAI
```

### Install backend dependencies

```bash
cd server
```

```bash
npm install
```

### Configure the backend

Create `server/.env` on your machine and set the variables described in [Environment Variables](#environment-variables). Environment files and secrets should remain local and must not be committed.

### Start the backend

```bash
npm start
```

The API listens on port `5000` by default, or on the port configured by `PORT`.

### Install and start the frontend

In a second terminal, from the repository root:

```bash
cd client
```

```bash
npm install
```

```bash
npm run dev
```

Vite prints the local frontend URL when it starts. By default, the frontend sends API requests to `http://localhost:5000/api`.

### Run tests and build the frontend

Run the backend test suite:

```bash
cd server
```

```bash
npm test
```

Run the client CSV utility tests (the client package does not define an `npm test` script):

```bash
cd client
```

```bash
node --test src/utils/candidateCsv.test.js
```

Create a production frontend build:

```bash
cd client
```

```bash
npm run build
```

## Environment Variables

| Variable | Required | Used by | Description |
|---|---|---|---|
| `PORT` | No | Backend | Express port. Defaults to `5000`. |
| `MONGO_URI` | Yes | Backend | MongoDB connection URI. |
| `JWT_SECRET` | Yes | Backend | Secret used to sign and verify JWTs. Tokens expire after seven days. |
| `ENCRYPTION_KEY` | Yes | Backend | Exactly 32 characters; used as the AES-256-CTR key to encrypt stored Gemini API keys. Use a private, random ASCII value. |
| `GEMINI_API_KEY` | No | Backend | Optional server-side fallback key. A user's saved BYOK key takes precedence. AI operations need either this fallback or a key saved for the user. |
| `VITE_API_URL` | No | Frontend | Backend origin without `/api`, for example `http://localhost:5000`. The client appends `/api`; if unset, it uses `http://localhost:5000/api`. |

The backend loads `server/.env`. To override the frontend API origin locally, set `VITE_API_URL` in a Vite environment file such as `client/.env.local`, then restart the Vite server. Do not put private credentials in `VITE_*` variables: Vite variables are bundled into client-side code.

Example values below are placeholders only:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/recruitai
JWT_SECRET=replace-with-a-private-random-secret
ENCRYPTION_KEY=0123456789abcdef0123456789abcdef
GEMINI_API_KEY=replace-with-your-gemini-api-key
```

## API Documentation

All routes are prefixed with `/api`. Protected routes require `Authorization: Bearer <JWT>`. Registration and login are public.

| HTTP Method | Endpoint | Purpose | Authentication |
|---|---|---|---|
| `POST` | `/api/auth/register` | Register an account and return a JWT | No |
| `POST` | `/api/auth/login` | Authenticate and return a JWT | No |
| `GET` | `/api/auth/me` | Get the authenticated user's profile and API-key status | Yes |
| `POST` | `/api/user/setup-key` | Save the authenticated user's encrypted Gemini API key | Yes |
| `GET` | `/api/user/top-candidates` | Get up to 10 verified, scored, non-disqualified candidates | Yes |
| `DELETE` | `/api/user/reset-job` | Delete the authenticated user's candidates and job configurations | Yes |
| `POST` | `/api/job-config/` | Create an active job configuration; can include benchmark PDFs | Yes |
| `POST` | `/api/job-config/parse-benchmarks` | Parse benchmark PDFs and return derived criteria without saving a config | Yes |
| `GET` | `/api/job-config/active` | Get the authenticated user's active job configuration | Yes |
| `PUT` | `/api/job-config/active` | Update active criteria or weights and recalculate candidates | Yes |
| `POST` | `/api/job-config/rollback` | Restore the previous saved scoring configuration | Yes |
| `POST` | `/api/candidates/upload` | Upload, validate, and parse one candidate resume PDF | Yes |
| `GET` | `/api/candidates/` | List the authenticated user's candidates | Yes |
| `GET` | `/api/candidates/:id` | Get a candidate belonging to the authenticated user | Yes |
| `POST` | `/api/candidates/:id/predict` | Score a verified candidate against the active job configuration | Yes |
| `POST` | `/api/candidates/:id/rate` | Submit or update a reviewer rating from 1 to 10 | Yes |
| `PATCH` | `/api/candidates/:id/status` | Update a candidate's pipeline stage | Yes |
| `DELETE` | `/api/candidates/:id` | Delete a candidate belonging to the authenticated user | Yes |

The CSV export is generated in the frontend; it does not use a separate export API endpoint.

## Security and Data Handling

- **Passwords:** Account passwords are hashed with `bcryptjs` before persistence.
- **JWT authentication:** Protected routes verify bearer tokens signed with `JWT_SECRET`. Tokens are issued with a seven-day expiry.
- **Gemini API keys:** A user's key is encrypted using AES-256-CTR with a random 16-byte IV before being stored in MongoDB. The encryption key must be configured on the backend and is not supplied by the user.
- **Account data isolation:** Candidate reads and writes are filtered by the authenticated user; job configuration operations use the authenticated user's ID.
- **Resume files:** Multer uses in-memory storage, so original uploaded PDF bytes are not written to the server filesystem. Extracted resume text and parsed candidate information are stored in MongoDB.
- **AI processing:** Resume text or, for scanned/low-text PDFs, the PDF itself is sent to Google Gemini for parsing. Skill labels are sent for embedding generation.
- **Validation:** Resume content, benchmark PDF inputs, pipeline stages, ratings, and scoring criteria have server-side checks. These application checks do not replace operational security controls such as protecting environment variables and securing the MongoDB deployment.

## Testing

The backend uses Node.js's built-in `node:test` runner (`npm test` runs `node --test`). Its test files cover scoring-configuration validation, resume validation, benchmark validation, candidate prediction guards, recalculation and job-weight tuning, and leaderboard verification.

The frontend includes focused Node tests for CSV candidate eligibility, score-based ordering, and valid zero scores. Run them with `node --test src/utils/candidateCsv.test.js` from `client/`.

These are automated unit/regression tests for selected behaviors; they are not a claim of full application or production integration coverage.

## Future Improvements

Possible future work—not currently implemented—includes:

- Add continuous integration for backend tests, frontend tests, and production builds.
- Add integration tests for authenticated API flows and MongoDB-backed behavior.
- Add operational observability and an auditable history of candidate review and configuration changes.
- Add deployment documentation and a production deployment pipeline.

## Author

**Geetanjali Saini**

- GitHub: [Geetanjali Saini](https://github.com/Geetanjalii-01)
- LinkedIn: [Geetanjali Saini](https://www.linkedin.com/in/sainigeetanjali/)
- Email: [geetanjali.saini.it@gmail.com](mailto:geetanjali.saini.it@gmail.com)

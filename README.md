# StudyFlow — Smart Study Planner

StudyFlow is a responsive study planner with a premium dashboard, task and subject management, progress statistics, and a MongoDB-backed REST API.

## Project structure

```text
StudyFlow/
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── backend/
│   ├── models/
│   │   ├── Subject.js
│   │   └── Task.js
│   ├── routes/
│   │   ├── dashboardRoutes.js
│   │   ├── subjectRoutes.js
│   │   └── taskRoutes.js
│   ├── utils/
│   │   └── validation.js
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── .gitignore
└── README.md
```

## Requirements

- Node.js 18 or newer
- MongoDB running locally, or a MongoDB Atlas database and connection string

## Configure MongoDB and environment

1. Start MongoDB locally, or create an Atlas cluster and database user.
2. From the project root, copy the example environment file:

   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```

3. Edit `backend\.env`. Set `MONGODB_URI` to your local MongoDB URI or Atlas connection string. Keep credentials private; `.env` is ignored by Git.

   ```dotenv
   PORT=5000
   HOST=127.0.0.1
   MONGODB_URI=mongodb://127.0.0.1:27017/studyflow
   CORS_ORIGINS=http://localhost:5000,http://127.0.0.1:5000
   ```

   For Atlas, use the connection URI supplied by MongoDB, including the database name. URL-encode special characters in the database username or password.

## Install and start

From the project root:

```powershell
Set-Location backend
npm install
npm start
```

The server connects to MongoDB, initializes the four default subjects if the database has none, and serves the frontend and API on the same origin. Open <http://localhost:5000> in your browser. Do not open `frontend\index.html` directly; the app uses the backend API.

## REST API

All responses are JSON. Task `subject` values are MongoDB subject IDs in requests and populated subject objects in task responses. Task status is `pending` or `completed`; priority is `low`, `medium`, or `high`.

The dashboard stats response includes `totalTasks`, `completedTasks`, `pendingTasks`, `overdueTasks`, `completionPercentage`, `dueTodayTasks`, and `subjectStats`. Subject statistics include subjects with no tasks.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/tasks` | List tasks |
| GET | `/api/tasks/:id` | Get a task |
| POST | `/api/tasks` | Create a task |
| PUT | `/api/tasks/:id` | Replace task fields |
| DELETE | `/api/tasks/:id` | Delete a task |
| GET | `/api/subjects` | List subjects |
| POST | `/api/subjects` | Create a subject |
| PUT | `/api/subjects/:id` | Update a subject |
| DELETE | `/api/subjects/:id` | Delete a subject with no associated tasks |
| GET | `/api/dashboard/stats` | Get dashboard and subject statistics; optional `?date=YYYY-MM-DD` for local-day counts |
| GET | `/api/health` | Check server and database availability |

### Example requests

PowerShell examples:

```powershell
$subjects = Invoke-RestMethod http://localhost:5000/api/subjects
$subjectId = $subjects[0]._id

$task = Invoke-RestMethod `
  -Method Post `
  -Uri http://localhost:5000/api/tasks `
  -ContentType "application/json" `
  -Body (@{
    title = "Review chapter 4"
    description = "Make flash cards for key terms"
    subject = $subjectId
    priority = "high"
    dueDate = (Get-Date -Format "yyyy-MM-dd")
    status = "pending"
  } | ConvertTo-Json)

Invoke-RestMethod http://localhost:5000/api/tasks
Invoke-RestMethod http://localhost:5000/api/dashboard/stats

Invoke-RestMethod `
  -Method Put `
  -Uri "http://localhost:5000/api/tasks/$($task._id)" `
  -ContentType "application/json" `
  -Body (@{
    title = "Review chapter 4"
    description = "Finished flash cards"
    subject = $subjectId
    priority = "medium"
    dueDate = (Get-Date -Format "yyyy-MM-dd")
    status = "completed"
  } | ConvertTo-Json)

Invoke-RestMethod -Method Delete -Uri "http://localhost:5000/api/tasks/$($task._id)"
```

The dashboard refreshes its tasks, subjects, and statistics from the API after mutations. API validation errors use appropriate 4xx responses; unexpected server errors return 500 without exposing internal details.

# Task 3 — TaskFlow: Project Management Tool

CodeAlpha Full Stack Development Internship — **Task 3**.

A collaborative project management tool built with **HTML, CSS, JavaScript** on the frontend and **Node.js, Express.js, SQLite** on the backend.

## Features

- User registration, login and secure sessions
- Create group projects and add members by email
- Project dashboard with task progress for each project
- Kanban-style project board with **To do / In progress / Done** columns
- Task cards with priority, due date, assignee and comment count
- Create, edit (status, priority, assignee, due date) and delete tasks
- Drag and drop task cards between board columns
- Comments inside every task
- Add new members to an existing project
- SQLite database storing users, projects, members, tasks and comments
- Responsive, mobile-friendly UI

## Tech Stack

| Layer | Tools |
| --- | --- |
| Frontend | HTML5, CSS3, Vanilla JavaScript (`public/`) |
| Backend | Node.js, Express.js (`server.js`) |
| Database | SQLite via Node's built-in `node:sqlite` (`projects.db`) |
| Auth | scrypt password hashing + server-side sessions in SQLite |

## Getting Started

Requires **Node.js 22.5 or newer** (uses the built-in `node:sqlite` module).

```bash
npm install
npm start
```

Open **http://localhost:3003**.

On first run the database is seeded with demo users and two sample projects
("Website Redesign" and "Mobile App Launch").

Demo login: **demo@taskflow.app / demo1234**

Team accounts you can add to a project by email (password `demo1234`):

- `priya@taskflow.app`
- `rahul@taskflow.app`
- `sneha@taskflow.app`

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/auth/register` | Create an account (name, email, password) |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | End the session |
| GET | `/api/auth/me` | Current user |
| GET | `/api/projects` | Projects you are a member of |
| POST | `/api/projects` | Create a project (name, description, member emails) |
| GET | `/api/projects/:id` | Project details, members, counts and tasks |
| POST | `/api/projects/:id/members` | Add a member by email |
| DELETE | `/api/projects/:id` | Delete a project (owner only) |
| POST | `/api/projects/:id/tasks` | Create a task |
| GET | `/api/tasks/:id` | Task details + comments |
| PATCH | `/api/tasks/:id` | Update title, description, status, priority, assignee or due date |
| DELETE | `/api/tasks/:id` | Delete a task |
| POST | `/api/tasks/:id/comments` | Add a comment inside a task |

## Project Structure

```
Task3_Project_Management_Tool/
├── server.js          # Express server + REST API + SQLite database
├── public/
│   ├── index.html     # Dashboard: project list + create project modal
│   ├── board.html     # Project board: columns, task cards, modals
│   ├── login.html     # Login / Register
│   ├── style.css      # Styles
│   └── app.js         # Frontend logic
├── package.json
└── README.md
```

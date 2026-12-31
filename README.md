# CodeAlpha Full Stack Development Internship — Tasks

**Intern:** Abhishek Sajeev Nair
**Student ID:** CA/DF1/443299
**Domain:** Full Stack Development
**Organization:** CodeAlpha

This repository contains the three tasks assigned for the CodeAlpha Full Stack Development internship (December 2026 batch).

## Tasks

| # | Task | Project | Folder | Default URL |
| --- | --- | --- | --- | --- |
| 1 | Simple E-commerce Store | **ShopSphere** | [`Task1_Ecommerce_Store`](./Task1_Ecommerce_Store) | http://localhost:3001 |
| 2 | Social Media Platform | **CircleUp** | [`Task2_Social_Media_Platform`](./Task2_Social_Media_Platform) | http://localhost:3002 |
| 3 | Project Management Tool | **TaskFlow** | [`Task3_Project_Management_Tool`](./Task3_Project_Management_Tool) | http://localhost:3003 |

> Task 4 (Real-Time Communication App) is optional and is not included.

## Common Tech Stack

Every task is a complete full stack application with the same clean, dependency-light setup:

- **Frontend:** HTML5, CSS3 and vanilla JavaScript (no build step)
- **Backend:** Node.js + Express.js REST API
- **Database:** SQLite through Node's built-in `node:sqlite` module (no native build tools needed)
- **Authentication:** `crypto.scryptSync` password hashing with HttpOnly cookie sessions stored in the database
- **Dependencies:** `express` only

**Requirement:** Node.js **22.5 or newer** (uses the built-in `node:sqlite` module).

## How to Run a Task

Each task lives in its own folder and runs independently on its own port.

```bash
cd Task1_Ecommerce_Store        # or Task2_Social_Media_Platform / Task3_Project_Management_Tool
npm install
npm start
```

Then open the URL shown in the table above. The SQLite database file is created and seeded automatically on first run.

### Task 1 — ShopSphere (Simple E-commerce Store)

Product listings with search, category filters and sorting; product detail pages; shopping cart; order processing with stock checks and order history; user registration and login. Database tables: `users`, `sessions`, `products`, `cart_items`, `orders`, `order_items`.

See [`Task1_Ecommerce_Store/README.md`](./Task1_Ecommerce_Store/README.md).

### Task 2 — CircleUp (Social Media Platform)

User profiles with bios and follower counts; posts and comments; likes; follow / unfollow with "Who to follow" suggestions; profile editing; feed. Database tables: `users`, `sessions`, `posts`, `comments`, `likes`, `follows`.

Demo login: `aarav@example.com` / `demo1234` (or create a new account).

See [`Task2_Social_Media_Platform/README.md`](./Task2_Social_Media_Platform/README.md).

### Task 3 — TaskFlow (Project Management Tool)

Group projects with members added by email; dashboard with per-project progress; Kanban project board (To do / In progress / Done); task cards with priority, due date and assignee; drag and drop between columns; comments inside tasks; task and project management. Database tables: `users`, `sessions`, `projects`, `project_members`, `tasks`, `task_comments`.

Demo login: `demo@taskflow.app` / `demo1234` (team accounts: `priya@taskflow.app`, `rahul@taskflow.app`, `sneha@taskflow.app` — same password).

See [`Task3_Project_Management_Tool/README.md`](./Task3_Project_Management_Tool/README.md).

## Repository Structure

```
codealpha_tasks/
├── README.md
├── .gitignore
├── Task1_Ecommerce_Store/
│   ├── server.js          # Express API + SQLite
│   ├── public/            # Frontend (HTML, CSS, JS)
│   ├── package.json
│   └── README.md
├── Task2_Social_Media_Platform/
│   ├── server.js
│   ├── public/
│   ├── package.json
│   └── README.md
└── Task3_Project_Management_Tool/
    ├── server.js
    ├── public/
    ├── package.json
    └── README.md
```

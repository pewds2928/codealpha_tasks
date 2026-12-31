# Task 2 — CircleUp: Social Media Platform

CodeAlpha Full Stack Development Internship — **Task 2**.

A mini social media app built with **HTML, CSS, JavaScript** on the frontend and **Node.js, Express.js, SQLite** on the backend.

## Features

- User registration, login and secure sessions
- User profiles with bio, post count, follower and following counts
- Create and delete posts in a live feed
- Like / unlike posts (one like per user)
- Comments on posts with instant updates
- Follow / unfollow users and "Who to follow" suggestions
- Edit your own profile (name and bio)
- SQLite database storing users, posts, comments, likes and follows
- Responsive, mobile-friendly UI

## Tech Stack

| Layer | Tools |
| --- | --- |
| Frontend | HTML5, CSS3, Vanilla JavaScript (`public/`) |
| Backend | Node.js, Express.js (`server.js`) |
| Database | SQLite via Node's built-in `node:sqlite` (`social.db`) |
| Auth | scrypt password hashing + server-side sessions in SQLite |

## Getting Started

Requires **Node.js 22.5 or newer** (uses the built-in `node:sqlite` module).

```bash
npm install
npm start
```

Open **http://localhost:3002**.

On first run the database is seeded with 3 demo users and sample posts.
You can log in as **aarav@example.com / demo1234** or create your own account.

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/auth/register` | Create an account (name, username, email, password) |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | End the session |
| GET | `/api/auth/me` | Current user |
| PATCH | `/api/profile` | Update your name and bio |
| GET | `/api/posts` | Feed (optional `?username=`) |
| POST | `/api/posts` | Create a post |
| DELETE | `/api/posts/:id` | Delete your post |
| POST | `/api/posts/:id/like` | Like / unlike a post |
| GET | `/api/posts/:id/comments` | List comments |
| POST | `/api/posts/:id/comments` | Add a comment |
| GET | `/api/users/suggestions` | Suggested users to follow |
| GET | `/api/users/:username` | Profile details + user's posts |
| POST | `/api/users/:username/follow` | Follow / unfollow a user |

## Project Structure

```
Task2_Social_Media_Platform/
├── server.js          # Express server + REST API + SQLite database
├── public/
│   ├── index.html     # Feed (composer, posts, suggestions)
│   ├── profile.html   # User profile page
│   ├── login.html     # Login / Register
│   ├── style.css      # Styles
│   └── app.js         # Frontend logic
├── package.json
└── README.md
```

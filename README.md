# Student Management

Keep student and course records in one place. This project is a REST API built
with Node.js and Express, with a simple dashboard on top that works on
computers and phones.

![The dashboard showing a register of students with search, a department filter, and buttons to manage courses, edit and delete](docs/screenshot.png)

## What it can do

* Add, view, edit and delete students and courses
* Search students by name, matric number, department or email
* Filter students by department
* Put students on courses, and see who is on each one
* Check every entry and explain exactly what needs fixing
* Refuse duplicate emails, matric numbers and course codes
* Lock all records behind an API key
* Email students when their record changes (optional)

## Run it

You need [Node.js](https://nodejs.org) 20.17 or newer. There is no database to
set up.

```bash
git clone https://github.com/Niac04/Student_Management.git
cd Student_Management
npm install
npm run seed
npm start
```

Then open http://localhost:5000

`npm run seed` adds a few made up students and courses so there is something to
look at. Skip it to start empty.

## Settings

Everything is optional. Copy `.env.example` to `.env` and change what you need.

| Setting | What it does |
|---|---|
| `PORT` | The port to run on. The default is 5000 |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Use MySQL instead of the built in SQLite file |
| `API_KEY` | Locks all records. Requests must send it in the `x-api-key` header, and the dashboard asks for it |
| `EMAIL_USER`, `EMAIL_PASS` | A Gmail address and app password for notification emails |

> **Before putting this online, set `API_KEY`.** Without it, anyone who can
> reach the address can read and change student records.

## API

Every address starts with `/api`. The older addresses without `/api` still work.

| Method | Address | What it does |
|---|---|---|
| GET | `/students` | List students |
| POST | `/students` | Add a student |
| GET | `/students/:id` | Get one student |
| PUT | `/students/:id` | Update a student |
| DELETE | `/students/:id` | Delete a student |
| GET | `/students/:id/courses` | List a student's courses |
| GET | `/courses` | List courses |
| POST | `/courses` | Add a course |
| GET | `/courses/:id` | Get one course |
| PUT | `/courses/:id` | Update a course |
| DELETE | `/courses/:id` | Delete a course |
| GET | `/courses/:id/students` | List the students on a course |
| POST | `/courses/:courseId/enroll/:studentId` | Put a student on a course |
| DELETE | `/courses/:courseId/enroll/:studentId` | Take a student off a course |

Both lists accept `search`, `page` and `limit`. Students also accept
`department`. For example: `/api/students?search=ada&page=1&limit=20`

**Adding a student**

```json
{
  "name": "Ada Obi",
  "matricNumber": "SMS/26/008",
  "age": 20,
  "department": "Computer Science",
  "email": "ada.obi@example.com"
}
```

`matricNumber` is optional. To try every request, import
`postman_collection.json` into Postman.

## Run the tests

```bash
npm test
```

The tests use a temporary database, so your records are never touched.

## Project structure

| Path | Purpose |
|---|---|
| `src/server.js` | Connects to the database, then starts the app |
| `src/app.js` | Sets up Express, the dashboard and the routes |
| `src/controllers/`, `src/routes/` | What each address does |
| `src/models/` | Students, courses and enrolments |
| `src/services/` | Notification emails |
| `src/middleware/`, `src/utils/` | API key, errors, validation and search |
| `public/` | The dashboard |
| `tests/` | Automatic tests |

**Built with** Node.js, Express, Sequelize, SQLite or MySQL, and plain HTML, CSS
and JavaScript.

## Known limitations

* There is one shared API key, not a login for each person.
* There is no limit on how often requests can be made.

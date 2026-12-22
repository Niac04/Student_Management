# Student Management

Keep student and course records in one place. This project is a REST API built
with Node.js and Express, with a simple dashboard on top that works on
computers and phones.

![The dashboard showing a register of students with search, a department filter, and buttons to manage courses, edit and delete](docs/screenshot.png)

## What it can do

**For the admin**

* Add, edit and delete students and courses, with parent contact details
* Create an account for each teacher and choose which courses they teach
* Reset passwords, or switch an account off straight away
* Set the school's name and main colour
* Download the student list for Excel

**For teachers**

* See every student, and search by name, matric number, department or email
* Add students to the courses they teach
* Mark attendance as present, late or absent
* Enter CA and exam scores, and see totals and grades worked out

**For everyone**

* Open a report for any student and print it or save it as a PDF
* Use it on a computer or a phone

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

Then open http://localhost:5000. The first time, the page asks for a **setup
code**, which is printed in the terminal. Use it to create the admin account.

`npm run seed` adds a few made up students and courses so there is something to
look at. Skip it to start empty.

**Adding a teacher:** open the Teachers tab and press Add account. You get a
temporary password to give them, and they choose their own when they first log
in. Then edit a course and pick them as its teacher.

**Forgotten admin password:** run `npm run reset-admin your@email.com`

## Settings

Everything is optional. Copy `.env.example` to `.env` and change what you need.

| Setting | What it does |
|---|---|
| `PORT` | The port to run on. The default is 5000 |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Use MySQL instead of the built in SQLite file |
| `API_KEY` | Lets scripts and Postman in without logging in, through the `x-api-key` header. It has full admin access |
| `TRUST_PROXY` | Set to 1 when hosting behind one proxy, as most hosting services do |
| `EMAIL_USER`, `EMAIL_PASS` | A Gmail address and app password for notification emails |

> **Before putting this online,** make sure the address uses HTTPS, so passwords
> and student records are private on the way to the server.

## Grades

CA is marked out of 40 and the exam out of 60. A is 70 and above, B 60, C 50,
D 45, E 40, and F is below 40. To use another scale, edit `src/utils/grades.js`.

## API

Every address starts with `/api` and needs a login or an API key. The older
addresses without `/api` still work. Teachers can read everything except
accounts, and can change places, attendance and scores on their own courses.

| Method | Address | What it does |
|---|---|---|
| GET | `/students` | List students |
| POST | `/students` | Add a student |
| GET | `/students/:id` | Get one student |
| PUT | `/students/:id` | Update a student |
| DELETE | `/students/:id` | Delete a student |
| GET | `/students/:id/courses` | List a student's courses |
| GET | `/students/:id/report` | Results and attendance for one student |
| GET | `/students/export` | Download all students as a CSV file (admin) |
| GET | `/courses` | List courses |
| POST | `/courses` | Add a course |
| GET | `/courses/:id` | Get one course |
| PUT | `/courses/:id` | Update a course |
| DELETE | `/courses/:id` | Delete a course |
| GET | `/courses/:id/students` | List the students on a course |
| POST | `/courses/:courseId/enroll/:studentId` | Put a student on a course |
| DELETE | `/courses/:courseId/enroll/:studentId` | Take a student off a course |
| GET, PUT | `/courses/:id/attendance` | Read or save attendance for a date |
| GET, PUT | `/courses/:id/scores` | Read or save scores |
| GET, POST | `/users` | List or add accounts (admin) |
| PUT | `/users/:id` | Update an account (admin) |
| POST | `/users/:id/reset` | Make a new temporary password (admin) |

Both lists accept `search`, `page` and `limit`. Students also accept
`department`. For example: `/api/students?search=ada&page=1&limit=20`

**Adding a student**

```json
{
  "name": "Ada Obi",
  "matricNumber": "SMS/26/008",
  "age": 20,
  "department": "Computer Science",
  "email": "ada.obi@example.com",
  "parentName": "Mrs Obi",
  "parentPhone": "0803 123 4567"
}
```

`matricNumber`, `parentName` and `parentPhone` are optional. To try the requests
yourself, set an `API_KEY` and import `postman_collection.json` into Postman.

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
| `src/models/` | Students, courses, accounts, scores and attendance |
| `src/services/` | Logins, passwords and notification emails |
| `src/middleware/`, `src/utils/` | Permissions, errors, validation, search and grades |
| `public/` | The dashboard |
| `tests/` | Automatic tests |

**Built with** Node.js, Express, Sequelize, SQLite or MySQL, and plain HTML, CSS
and JavaScript.

## How accounts are protected

* Passwords are stored as salted scrypt hashes, never as text.
* Logins last 12 hours. Changing or resetting a password ends every other login.
* Five wrong passwords in a row mean a 15 minute wait.
* Every permission is checked on the server, not only hidden on the page.

## Known limitations

* Scores are kept once per course, with no terms or sessions yet.
* There are no automatic backups. Copy the `data` folder regularly.
* There is no record of who changed what.

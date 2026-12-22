import nodemailer from "nodemailer";

const { EMAIL_USER, EMAIL_PASS } = process.env;
const transporter =
  EMAIL_USER && EMAIL_PASS
    ? nodemailer.createTransport({ service: "gmail", auth: { user: EMAIL_USER, pass: EMAIL_PASS } })
    : null;

const MESSAGES = {
  created: ["Welcome to Student Management", "You have been registered in the Student Management system."],
  updated: ["Your student record was updated", "Your student record has been updated. If you did not expect this, contact the school."],
  deleted: ["Your student record was removed", "Your student record has been removed. If you did not expect this, contact the school."],
};

// Runs in the background: a failed email never affects the API response.
export function notifyStudent(student, event) {
  if (!transporter) return;
  const [subject, message] = MESSAGES[event];
  transporter
    .sendMail({
      from: EMAIL_USER,
      to: student.email,
      subject,
      text: `Hi ${student.name},\n\n${message}\n\nRegards,\nAdministration`,
    })
    .catch((err) => console.error(`Could not send the "${event}" email:`, err.message));
}

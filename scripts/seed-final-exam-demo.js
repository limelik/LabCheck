import "dotenv/config";
import bcrypt from "bcryptjs";
import { pool } from "../server/db.js";

const teacherEmail = "demo.teacher@polytechnic.am";
const demoCode = "EXAM-DEMO";
const labGroupCode = "EXAM-DEMO-1";
const demoStudents = [
  { name: "Arpi", grades: [4, 4, 3, 4], examScore: 4 },
  { name: "Narek", grades: [3, 4, 4, 3], examScore: 3 },
  { name: "Sona", grades: [4, 3, 4, 4], examScore: 2 },
];
const midtermLabs = [
  [
    ["Library data model", "Identify the entities and relationships in a campus library."],
    ["Tables and constraints", "Create the schema and enforce the catalogue rules."],
    ["Catalogue queries", "Find available books and summarize the collection by category."],
    ["Borrowing report", "Join members, books, and loans to report overdue items."],
  ],
  [
    ["Transaction boundaries", "Record a loan and update availability in one transaction."],
    ["Indexes and query plans", "Compare the execution plan before and after adding an index."],
    ["Reporting views", "Create a reusable view for circulation and overdue reports."],
    ["Database access", "Define the minimum privileges needed by the circulation desk."],
  ],
];

async function seed(connection) {
  await connection.query("SELECT student_subject_enrollment_id FROM student_course_results LIMIT 0");
  const [[existing]] = await connection.execute(
    `SELECT u.id, EXISTS (
       SELECT 1 FROM teachers t
       JOIN teacher_subject_assignments a ON a.teacher_id = t.id
       JOIN lab_groups g ON g.id = a.lab_group_id
       JOIN subject_group_offerings o ON o.id = a.subject_group_offering_id
       JOIN subjects s ON s.id = o.subject_id
       WHERE t.user_account_id = u.id AND g.code = ? AND s.code = ?
     ) AS isDemo
     FROM user_accounts u WHERE u.email = ?`,
    [labGroupCode, demoCode, teacherEmail]
  );
  if (existing) {
    if (!existing.isDemo) throw new Error(`${teacherEmail} is already in use by another account.`);
    return false;
  }

  const passwordHash = await bcrypt.hash("demopass", 12);
  const [{ insertId: teacherAccountId }] = await connection.execute(
    `INSERT INTO user_accounts (email, password_hash, account_type, approval_status, email_verified_at)
     VALUES (?, ?, 'TEACHER', 'APPROVED', UTC_TIMESTAMP())`, [teacherEmail, passwordHash]
  );
  const [{ insertId: teacherId }] = await connection.execute(
    "INSERT INTO teachers (user_account_id, first_name, last_name) VALUES (?, 'Final Exam', 'Demo')",
    [teacherAccountId]
  );
  const [{ insertId: unitId }] = await connection.execute(
    "INSERT INTO academic_units (code, name, unit_type) VALUES (?, 'Exam Demonstration', 'FACULTY')", [demoCode]
  );
  const [{ insertId: specializationId }] = await connection.execute(
    "INSERT INTO specializations (academic_unit_id, code, name) VALUES (?, ?, 'Final Exam Demonstration')",
    [unitId, demoCode]
  );
  const [{ insertId: groupId }] = await connection.execute(
    "INSERT INTO academic_groups (specialization_id, code, name) VALUES (?, ?, 'Final Exam Demo Group')",
    [specializationId, demoCode]
  );
  const [{ insertId: labGroupId }] = await connection.execute(
    "INSERT INTO lab_groups (academic_group_id, code) VALUES (?, ?)", [groupId, labGroupCode]
  );
  const [{ insertId: subjectId }] = await connection.execute(
    "INSERT INTO subjects (code, name) VALUES (?, 'Databases (Final Exam Demo)')", [demoCode]
  );
  const [{ insertId: offeringId }] = await connection.execute(
    `INSERT INTO subject_group_offerings (subject_id, academic_group_id, academic_year, semester)
     VALUES (?, ?, '2025-2026', 'Fall')`, [subjectId, groupId]
  );
  await connection.execute(
    "INSERT INTO offering_midterms (subject_group_offering_id, midterm_no) VALUES (?, 1), (?, 2)",
    [offeringId, offeringId]
  );
  await connection.execute(
    `INSERT INTO teacher_subject_assignments (teacher_id, subject_group_offering_id, lab_group_id)
     VALUES (?, ?, ?)`, [teacherId, offeringId, labGroupId]
  );

  const roster = [];
  for (const [index, student] of demoStudents.entries()) {
    const email = `demo.final-exam.student-${index + 1}@polytechnic.am`;
    const [{ insertId: accountId }] = await connection.execute(
      `INSERT INTO user_accounts (email, password_hash, account_type, approval_status, email_verified_at)
       VALUES (?, 'demo-account-disabled', 'STUDENT', 'APPROVED', UTC_TIMESTAMP())`, [email]
    );
    const [{ insertId: studentId }] = await connection.execute(
      "INSERT INTO students (user_account_id, academic_group_id, first_name, last_name) VALUES (?, ?, ?, 'Demo')",
      [accountId, groupId, student.name]
    );
    const [{ insertId: enrollmentId }] = await connection.execute(
      `INSERT INTO student_subject_enrollments (student_id, subject_group_offering_id, lab_group_id, default_lab_group_id)
       VALUES (?, ?, ?, ?)`, [studentId, offeringId, labGroupId, labGroupId]
    );
    roster.push({ ...student, enrollmentId });
  }

  let labNumber = 0;
  for (const [midtermIndex, labs] of midtermLabs.entries()) {
    const midterm = midtermIndex + 1;
    for (const [index, [title, description]] of labs.entries()) {
      const [{ insertId: labId }] = await connection.execute(
        `INSERT INTO lab_assignments (subject_group_offering_id, midterm_no, lab_number, title, description, max_grade)
         VALUES (?, ?, ?, ?, ?, 4)`, [offeringId, midterm, ++labNumber, title, description]
      );
      for (const { enrollmentId, grades } of roster) {
        await connection.execute(
          `INSERT INTO student_lab_results (lab_assignment_id, student_subject_enrollment_id, attendance, attendance_locked_at, grade)
           VALUES (?, ?, 'PRESENT', UTC_TIMESTAMP(), ?)`, [labId, enrollmentId, grades[index]]
        );
      }
      await connection.execute(
        "INSERT INTO lab_attendance_locks (lab_assignment_id, lab_group_id) VALUES (?, ?)", [labId, labGroupId]
      );
    }
    for (const { enrollmentId, examScore } of roster) {
      await connection.execute(
        `INSERT INTO student_midterm_results (student_subject_enrollment_id, midterm_no, exam_score)
         VALUES (?, ?, ?)`, [enrollmentId, midterm, examScore]
      );
    }
    await connection.execute(
      `INSERT INTO lab_group_midterm_locks (subject_group_offering_id, lab_group_id, midterm_no, locked_by_teacher_id)
       VALUES (?, ?, ?, ?)`, [offeringId, labGroupId, midterm, teacherId]
    );
  }
  return true;
}

let connection;
try {
  if (process.env.NODE_ENV === "production" || process.env.MYSQL_DATABASE !== "labcheck" ||
      !["localhost", "127.0.0.1", "::1"].includes(process.env.MYSQL_HOST)) {
    throw new Error("The final exam demo requires a local, non-production labcheck database.");
  }
  connection = await pool.getConnection();
  await connection.beginTransaction();
  const created = await seed(connection);
  await connection.commit();
  console.log(created
    ? `Final exam demo ready for ${teacherEmail} in ${labGroupCode}.`
    : "The final exam demo already exists. Its account and results were preserved.");
} catch (error) {
  if (connection) await connection.rollback();
  console.error(error.code === "ER_NO_SUCH_TABLE"
    ? "Apply the final exam migration before seeding the demo."
    : error.message);
  process.exitCode = 1;
} finally {
  connection?.release();
  await pool.end();
}

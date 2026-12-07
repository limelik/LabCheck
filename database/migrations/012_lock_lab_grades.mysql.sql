-- Attendance locks also finalize lab grades. An outstanding absence can finish with no grade.
CREATE OR REPLACE VIEW student_midterm_progress AS
SELECT
  progress.student_subject_enrollment_id,
  progress.midterm_no,
  progress.lab_count,
  progress.absences,
  progress.lab_points,
  progress.exam_points,
  CASE
    WHEN progress.lab_points IS NULL OR progress.exam_points IS NULL THEN NULL
    ELSE progress.lab_points + progress.exam_points
  END AS overall_points,
  progress.eligibility
FROM (
  SELECT
    sse.id AS student_subject_enrollment_id,
    om.midterm_no,
    COUNT(la.id) AS lab_count,
    COALESCE(SUM(CASE WHEN slr.attendance = 'ABSENT' AND slr.made_up_at IS NULL THEN 1 ELSE 0 END), 0) AS absences,
    CASE
      WHEN COUNT(la.id) = 0 OR
        SUM(CASE WHEN la.id IS NOT NULL AND slr.grade IS NULL AND (
          slr.id IS NULL OR slr.attendance <> 'ABSENT' OR slr.made_up_at IS NOT NULL
        ) THEN 1 ELSE 0 END) > 0
      THEN NULL
      ELSE COALESCE(SUM(slr.grade), 0)
    END AS lab_points,
    MAX(smr.exam_score) AS exam_points,
    CASE
      WHEN COALESCE(SUM(CASE WHEN slr.attendance = 'ABSENT' AND slr.made_up_at IS NULL THEN 1 ELSE 0 END), 0)
        >= 3 THEN 'NOT_ALLOWED'
      ELSE 'ALLOWED'
    END AS eligibility
  FROM student_subject_enrollments sse
  JOIN subject_group_offerings sgo ON sgo.id = sse.subject_group_offering_id
  JOIN offering_midterms om ON om.subject_group_offering_id = sgo.id
  LEFT JOIN lab_assignments la ON la.subject_group_offering_id = om.subject_group_offering_id
    AND la.midterm_no = om.midterm_no
  LEFT JOIN student_lab_results slr ON slr.lab_assignment_id = la.id
    AND slr.student_subject_enrollment_id = sse.id
  LEFT JOIN student_midterm_results smr
    ON smr.student_subject_enrollment_id = sse.id AND smr.midterm_no = om.midterm_no
  GROUP BY sse.id, om.midterm_no
) AS progress;

DELIMITER $$
DROP TRIGGER IF EXISTS student_lab_results_preserve_attendance$$
CREATE TRIGGER student_lab_results_preserve_attendance
BEFORE UPDATE ON student_lab_results
FOR EACH ROW
BEGIN
  IF OLD.attendance_locked_at IS NOT NULL AND (
    NOT (NEW.attendance_locked_at <=> OLD.attendance_locked_at) OR
    NEW.attendance <> OLD.attendance OR
    NEW.lab_assignment_id <> OLD.lab_assignment_id OR
    NEW.student_subject_enrollment_id <> OLD.student_subject_enrollment_id
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This attendance is locked.';
  END IF;
  IF OLD.attendance_locked_at IS NOT NULL AND NOT (NEW.grade <=> OLD.grade) AND (
    OLD.grade IS NOT NULL OR NEW.grade IS NULL OR OLD.attendance = 'UNMARKED' OR
    (OLD.attendance = 'ABSENT' AND OLD.made_up_at IS NULL)
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This lab grade is locked.';
  END IF;
  IF OLD.made_up_at IS NOT NULL AND NOT (NEW.made_up_at <=> OLD.made_up_at) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This make-up is already recorded.';
  END IF;
END$$

DROP TRIGGER IF EXISTS offering_midterms_validate_before_update$$
CREATE TRIGGER offering_midterms_validate_before_update
BEFORE UPDATE ON offering_midterms
FOR EACH ROW
BEGIN
  DECLARE v_lab_points INT UNSIGNED DEFAULT 0;
  IF OLD.status = 'LOCKED' AND NEW.status <> 'LOCKED' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A locked midterm cannot be reopened.';
  END IF;
  IF OLD.status = 'LOCKED' AND (
      NEW.subject_group_offering_id <> OLD.subject_group_offering_id OR
      NEW.midterm_no <> OLD.midterm_no OR
      NOT (NEW.locked_at <=> OLD.locked_at) OR
      NOT (NEW.locked_by_teacher_id <=> OLD.locked_by_teacher_id)) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A locked midterm cannot be changed.';
  END IF;
  IF NEW.status = 'LOCKED' AND OLD.status = 'OPEN' THEN
    SELECT COALESCE(SUM(max_grade), 0)
    INTO v_lab_points
    FROM lab_assignments
    WHERE subject_group_offering_id = NEW.subject_group_offering_id
      AND midterm_no = NEW.midterm_no;
    IF v_lab_points <> 16 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Midterm lab maximum grades must total exactly 16 points before locking.';
    END IF;
    IF EXISTS (
      SELECT 1 FROM student_subject_enrollments sse
      WHERE sse.subject_group_offering_id = NEW.subject_group_offering_id
        AND (
          NOT EXISTS (
            SELECT 1 FROM student_midterm_results smr
            WHERE smr.student_subject_enrollment_id = sse.id
              AND smr.midterm_no = NEW.midterm_no
              AND smr.exam_score IS NOT NULL
          ) OR EXISTS (
            SELECT 1 FROM lab_assignments la
            LEFT JOIN student_lab_results slr
              ON slr.lab_assignment_id = la.id
              AND slr.student_subject_enrollment_id = sse.id
            WHERE la.subject_group_offering_id = NEW.subject_group_offering_id
              AND la.midterm_no = NEW.midterm_no
              AND (slr.id IS NULL OR slr.attendance = 'UNMARKED'
                OR (slr.grade IS NULL AND (slr.attendance <> 'ABSENT' OR slr.made_up_at IS NOT NULL)))
          )
        )
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Every enrolled student needs lab grades, attendance, and an exam score before locking.';
    END IF;
    IF NEW.midterm_no = 2 AND NOT EXISTS (
      SELECT 1 FROM offering_midterms
      WHERE subject_group_offering_id = NEW.subject_group_offering_id
        AND midterm_no = 1 AND status = 'LOCKED'
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Lock the first midterm before the second.';
    END IF;
    IF NEW.locked_at IS NULL OR NEW.locked_by_teacher_id IS NULL OR
       NOT EXISTS (SELECT 1 FROM teacher_subject_assignments
                   WHERE teacher_id = NEW.locked_by_teacher_id
                     AND subject_group_offering_id = NEW.subject_group_offering_id) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'An assigned teacher and lock time are required.';
    END IF;
  END IF;
END$$

DROP TRIGGER IF EXISTS group_midterm_lock_validate$$
CREATE TRIGGER group_midterm_lock_validate
BEFORE INSERT ON lab_group_midterm_locks
FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM teacher_subject_assignments
      WHERE teacher_id = NEW.locked_by_teacher_id AND lab_group_id = NEW.lab_group_id
        AND subject_group_offering_id = NEW.subject_group_offering_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only an assigned teacher can finish this lab group.';
  END IF;
  IF NEW.midterm_no = 2 AND NOT EXISTS (SELECT 1 FROM lab_group_midterm_locks
      WHERE subject_group_offering_id = NEW.subject_group_offering_id
        AND lab_group_id = NEW.lab_group_id AND midterm_no = 1)
    AND NOT EXISTS (SELECT 1 FROM offering_midterms WHERE subject_group_offering_id = NEW.subject_group_offering_id
        AND midterm_no = 1 AND status = 'LOCKED') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Finish Midterm 1 for this group first.';
  END IF;
  IF (SELECT COALESCE(SUM(max_grade), 0) FROM lab_assignments
      WHERE subject_group_offering_id = NEW.subject_group_offering_id AND midterm_no = NEW.midterm_no) <> 16 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Midterm labs must total exactly 16 points.';
  END IF;
  IF EXISTS (SELECT 1 FROM student_subject_enrollments e
      LEFT JOIN student_midterm_results r ON r.student_subject_enrollment_id = e.id AND r.midterm_no = NEW.midterm_no
      WHERE e.subject_group_offering_id = NEW.subject_group_offering_id AND e.lab_group_id = NEW.lab_group_id
        AND (r.exam_score IS NULL OR EXISTS (SELECT 1 FROM lab_assignments la
          LEFT JOIN student_lab_results slr ON slr.lab_assignment_id = la.id AND slr.student_subject_enrollment_id = e.id
          WHERE la.subject_group_offering_id = NEW.subject_group_offering_id AND la.midterm_no = NEW.midterm_no
            AND (slr.id IS NULL OR slr.attendance = 'UNMARKED'
                OR (slr.grade IS NULL AND (slr.attendance <> 'ABSENT' OR slr.made_up_at IS NOT NULL)))))) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Complete grades, attendance, and exam scores for this lab group first.';
  END IF;
END$$

DELIMITER ;

CREATE TABLE IF NOT EXISTS student_final_exam_results (
  student_subject_enrollment_id INT UNSIGNED NOT NULL,
  exam_score TINYINT UNSIGNED NULL COMMENT 'NULL means absent. No row means pending.',
  PRIMARY KEY (student_subject_enrollment_id),
  CONSTRAINT final_exam_score_chk CHECK (exam_score IS NULL OR exam_score <= 60),
  CONSTRAINT final_exam_enrollment_fk FOREIGN KEY (student_subject_enrollment_id)
    REFERENCES student_subject_enrollments(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS lab_group_final_exam_locks (
  subject_group_offering_id INT UNSIGNED NOT NULL,
  lab_group_id INT UNSIGNED NOT NULL,
  locked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  locked_by_teacher_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (subject_group_offering_id, lab_group_id),
  CONSTRAINT final_exam_lock_offering_fk FOREIGN KEY (subject_group_offering_id)
    REFERENCES subject_group_offerings(id) ON DELETE RESTRICT,
  CONSTRAINT final_exam_lock_group_fk FOREIGN KEY (lab_group_id)
    REFERENCES lab_groups(id) ON DELETE RESTRICT,
  CONSTRAINT final_exam_lock_teacher_fk FOREIGN KEY (locked_by_teacher_id)
    REFERENCES teachers(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE OR REPLACE VIEW student_course_results AS
SELECT
  e.id AS student_subject_enrollment_id,
  m1.overall_points AS midterm_1_points,
  m2.overall_points AS midterm_2_points,
  CASE
    WHEN r.student_subject_enrollment_id IS NULL THEN 'PENDING'
    WHEN r.exam_score IS NULL THEN 'ABSENT'
    ELSE 'GRADED'
  END AS final_exam_status,
  CASE
    WHEN r.student_subject_enrollment_id IS NOT NULL THEN COALESCE(r.exam_score, 0)
  END AS final_exam_points,
  CASE
    WHEN r.student_subject_enrollment_id IS NOT NULL
    THEN m1.overall_points + m2.overall_points + COALESCE(r.exam_score, 0)
  END AS course_points,
  finished.locked_at AS released_at
FROM student_subject_enrollments e
JOIN offering_midterms om ON om.subject_group_offering_id = e.subject_group_offering_id AND om.midterm_no = 2
JOIN student_midterm_progress m1 ON m1.student_subject_enrollment_id = e.id AND m1.midterm_no = 1
JOIN student_midterm_progress m2 ON m2.student_subject_enrollment_id = e.id AND m2.midterm_no = 2
LEFT JOIN lab_group_midterm_locks ml ON ml.subject_group_offering_id = e.subject_group_offering_id
  AND ml.lab_group_id = e.lab_group_id AND ml.midterm_no = 2
LEFT JOIN student_final_exam_results r ON r.student_subject_enrollment_id = e.id
LEFT JOIN lab_group_final_exam_locks finished ON finished.subject_group_offering_id = e.subject_group_offering_id
  AND finished.lab_group_id = e.lab_group_id
WHERE om.status = 'LOCKED' OR ml.locked_at IS NOT NULL;

DELIMITER $$

DROP PROCEDURE IF EXISTS assert_final_exam_ready$$
CREATE PROCEDURE assert_final_exam_ready(IN p_offering_id INT UNSIGNED, IN p_lab_group_id INT UNSIGNED)
BEGIN
  DECLARE v_midterm_status VARCHAR(6);

  -- Serialize final result writes and releases with Midterm 2 completion.
  SET v_midterm_status = (SELECT status FROM offering_midterms
    WHERE subject_group_offering_id = p_offering_id AND midterm_no = 2 FOR UPDATE);

  IF v_midterm_status IS NULL OR (v_midterm_status <> 'LOCKED' AND NOT EXISTS (
    SELECT 1 FROM lab_group_midterm_locks
    WHERE subject_group_offering_id = p_offering_id AND lab_group_id = p_lab_group_id
      AND midterm_no = 2 FOR SHARE
  )) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Finish Midterm 2 for this lab group first.';
  END IF;
END$$

DROP PROCEDURE IF EXISTS assert_final_exam_result_writable$$
CREATE PROCEDURE assert_final_exam_result_writable(IN p_enrollment_id INT UNSIGNED)
BEGIN
  DECLARE v_offering_id INT UNSIGNED;
  DECLARE v_lab_group_id INT UNSIGNED;

  SELECT subject_group_offering_id, lab_group_id INTO v_offering_id, v_lab_group_id
    FROM student_subject_enrollments WHERE id = p_enrollment_id FOR SHARE;
  CALL assert_final_exam_ready(v_offering_id, v_lab_group_id);

  IF EXISTS (SELECT 1 FROM lab_group_final_exam_locks
    WHERE subject_group_offering_id = v_offering_id AND lab_group_id = v_lab_group_id FOR SHARE) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Final exam grades are locked.';
  END IF;
END$$

DROP TRIGGER IF EXISTS student_final_exam_results_before_insert$$
CREATE TRIGGER student_final_exam_results_before_insert
BEFORE INSERT ON student_final_exam_results
FOR EACH ROW
  CALL assert_final_exam_result_writable(NEW.student_subject_enrollment_id)$$

DROP TRIGGER IF EXISTS student_final_exam_results_before_update$$
CREATE TRIGGER student_final_exam_results_before_update
BEFORE UPDATE ON student_final_exam_results
FOR EACH ROW
BEGIN
  IF NEW.student_subject_enrollment_id <> OLD.student_subject_enrollment_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A final exam result cannot move to another enrollment.';
  END IF;
  CALL assert_final_exam_result_writable(OLD.student_subject_enrollment_id);
END$$

DROP TRIGGER IF EXISTS student_final_exam_results_before_delete$$
CREATE TRIGGER student_final_exam_results_before_delete
BEFORE DELETE ON student_final_exam_results
FOR EACH ROW
  CALL assert_final_exam_result_writable(OLD.student_subject_enrollment_id)$$

DROP TRIGGER IF EXISTS lab_group_final_exam_lock_before_insert$$
CREATE TRIGGER lab_group_final_exam_lock_before_insert
BEFORE INSERT ON lab_group_final_exam_locks
FOR EACH ROW
BEGIN
  CALL assert_final_exam_ready(NEW.subject_group_offering_id, NEW.lab_group_id);

  IF NOT EXISTS (SELECT 1 FROM teacher_subject_assignments
    WHERE subject_group_offering_id = NEW.subject_group_offering_id
      AND lab_group_id = NEW.lab_group_id AND teacher_id = NEW.locked_by_teacher_id FOR SHARE) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'You are not assigned to this lab group.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM student_subject_enrollments
    WHERE subject_group_offering_id = NEW.subject_group_offering_id AND lab_group_id = NEW.lab_group_id FOR SHARE) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'There are no students in this lab group.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM student_subject_enrollments e
    LEFT JOIN student_final_exam_results r ON r.student_subject_enrollment_id = e.id
    WHERE e.subject_group_offering_id = NEW.subject_group_offering_id AND e.lab_group_id = NEW.lab_group_id
      AND r.student_subject_enrollment_id IS NULL FOR SHARE
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Record a score or mark absent for every student before finishing.';
  END IF;
END$$

DROP TRIGGER IF EXISTS lab_group_final_exam_lock_before_update$$
CREATE TRIGGER lab_group_final_exam_lock_before_update
BEFORE UPDATE ON lab_group_final_exam_locks
FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Final exam grades are locked.'$$

DROP TRIGGER IF EXISTS lab_group_final_exam_lock_before_delete$$
CREATE TRIGGER lab_group_final_exam_lock_before_delete
BEFORE DELETE ON lab_group_final_exam_locks
FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Final exam grades are locked.'$$

DELIMITER ;

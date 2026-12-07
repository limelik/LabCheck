DELIMITER $$

CREATE TRIGGER IF NOT EXISTS lab_assignments_validate_edit_before_update
BEFORE UPDATE ON lab_assignments
FOR EACH ROW
BEGIN
  DECLARE v_total_grade DECIMAL(4, 2) DEFAULT NULL;
  DECLARE v_allocated_grade DECIMAL(6, 2) DEFAULT 0;

  IF NEW.id <> OLD.id OR NEW.lab_number <> OLD.lab_number OR
     NEW.subject_group_offering_id <> OLD.subject_group_offering_id OR NEW.midterm_no <> OLD.midterm_no THEN
    IF EXISTS (SELECT 1 FROM lab_group_midterm_locks
               WHERE (subject_group_offering_id = OLD.subject_group_offering_id AND midterm_no = OLD.midterm_no)
                  OR (subject_group_offering_id = NEW.subject_group_offering_id AND midterm_no = NEW.midterm_no)) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This midterm is locked.';
    END IF;
    IF EXISTS (SELECT 1 FROM offering_midterms WHERE status <> 'OPEN'
               AND ((subject_group_offering_id = OLD.subject_group_offering_id AND midterm_no = OLD.midterm_no)
                 OR (subject_group_offering_id = NEW.subject_group_offering_id AND midterm_no = NEW.midterm_no))) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Midterm is locked.';
    END IF;
  END IF;
  IF NEW.midterm_no = 2 AND (SELECT status FROM offering_midterms
      WHERE subject_group_offering_id = NEW.subject_group_offering_id AND midterm_no = 1) <> 'LOCKED' AND NOT EXISTS (SELECT 1 FROM lab_group_midterm_locks WHERE subject_group_offering_id = NEW.subject_group_offering_id AND midterm_no = 1) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Lock the first midterm before adding second-midterm labs.';
  END IF;
  IF EXISTS (SELECT 1 FROM student_lab_results WHERE lab_assignment_id = OLD.id AND grade > NEW.max_grade) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Existing result exceeds the new lab maximum.';
  END IF;
  IF (NEW.subject_group_offering_id <> OLD.subject_group_offering_id OR
      NEW.midterm_no <> OLD.midterm_no) AND
      EXISTS (SELECT 1 FROM student_lab_results WHERE lab_assignment_id = OLD.id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Lab with results cannot move to another offering or midterm.';
  END IF;
  IF NEW.subject_group_offering_id <> OLD.subject_group_offering_id AND
      (SELECT COUNT(*) FROM lab_assignments
       WHERE subject_group_offering_id = NEW.subject_group_offering_id) >= 14 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'An offering can have at most 14 labs.';
  END IF;

  SELECT
    sgo.total_grade
  INTO
    v_total_grade
  FROM subject_group_offerings sgo
  WHERE sgo.id = NEW.subject_group_offering_id
  LIMIT 1;

  IF v_total_grade IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Subject offering is required before saving a lab assignment.';
  END IF;

  SELECT
    COALESCE(SUM(la.max_grade), 0)
  INTO
    v_allocated_grade
  FROM lab_assignments la
  WHERE la.subject_group_offering_id = NEW.subject_group_offering_id
    AND la.midterm_no = NEW.midterm_no
    AND la.id <> OLD.id;

  IF v_allocated_grade + NEW.max_grade > v_total_grade THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Lab max grades cannot exceed the subject offering total grade.';
  END IF;
END$$

DROP TRIGGER IF EXISTS lab_assignments_validate_before_update$$

DROP TRIGGER IF EXISTS attachment_group_lock_insert$$
DROP TRIGGER IF EXISTS attachment_group_lock_update$$
DROP TRIGGER IF EXISTS attachment_group_lock_delete$$

DELIMITER ;

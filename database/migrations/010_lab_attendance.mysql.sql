CREATE TABLE IF NOT EXISTS lab_attendance_locks (
  lab_assignment_id INT UNSIGNED NOT NULL,
  lab_group_id INT UNSIGNED NOT NULL,
  locked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (lab_assignment_id, lab_group_id),
  CONSTRAINT attendance_lock_lab_fk FOREIGN KEY (lab_assignment_id)
    REFERENCES lab_assignments(id) ON DELETE RESTRICT,
  CONSTRAINT attendance_lock_group_fk FOREIGN KEY (lab_group_id)
    REFERENCES lab_groups(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- The migration runner can reapply all migrations. Add each column only once.
SET @attendance_already_installed = EXISTS (
  SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE()
    AND table_name = 'student_lab_results' AND column_name = 'attendance_locked_at'
);
SET @attendance_ddl = IF(
  @attendance_already_installed,
  'SELECT 1',
  'ALTER TABLE student_lab_results
     ADD COLUMN attendance_locked_at DATETIME NULL AFTER attendance,
     ADD COLUMN made_up_at DATETIME NULL AFTER attendance_locked_at,
     ADD CONSTRAINT student_lab_results_makeup_chk
       CHECK (made_up_at IS NULL OR (attendance = ''ABSENT'' AND attendance_locked_at IS NOT NULL))'
);
PREPARE attendance_ddl FROM @attendance_ddl;
EXECUTE attendance_ddl;
DEALLOCATE PREPARE attendance_ddl;

-- Preserve existing completed rolls up to the first incomplete lab in each subgroup.
INSERT INTO lab_attendance_locks (lab_assignment_id, lab_group_id)
SELECT numbered.lab_id, numbered.group_id
FROM (
  SELECT la.id AS lab_id, e.lab_group_id AS group_id,
    SUM(CASE WHEN COUNT(slr.id) = COUNT(*) THEN 0 ELSE 1 END) OVER (
      PARTITION BY la.subject_group_offering_id, la.midterm_no, e.lab_group_id
      ORDER BY la.lab_number ROWS UNBOUNDED PRECEDING
    ) AS incomplete_labs
  FROM lab_assignments la
  JOIN student_subject_enrollments e ON e.subject_group_offering_id = la.subject_group_offering_id
  LEFT JOIN student_lab_results slr ON slr.lab_assignment_id = la.id
    AND slr.student_subject_enrollment_id = e.id AND slr.attendance <> 'UNMARKED'
  GROUP BY la.id, la.subject_group_offering_id, la.midterm_no, la.lab_number, e.lab_group_id
) numbered
WHERE NOT @attendance_already_installed AND numbered.incomplete_labs = 0
ON DUPLICATE KEY UPDATE locked_at = lab_attendance_locks.locked_at;

UPDATE student_lab_results slr
JOIN student_subject_enrollments e ON e.id = slr.student_subject_enrollment_id
JOIN lab_attendance_locks al ON al.lab_assignment_id = slr.lab_assignment_id AND al.lab_group_id = e.lab_group_id
LEFT JOIN lab_assignments la ON la.id = slr.lab_assignment_id
LEFT JOIN offering_midterms om ON om.subject_group_offering_id = la.subject_group_offering_id
  AND om.midterm_no = la.midterm_no
LEFT JOIN lab_group_midterm_locks ml ON ml.subject_group_offering_id = la.subject_group_offering_id
  AND ml.lab_group_id = e.lab_group_id AND ml.midterm_no = la.midterm_no
SET slr.attendance_locked_at = al.locked_at
WHERE slr.attendance_locked_at IS NULL AND slr.attendance <> 'UNMARKED'
  AND om.status = 'OPEN' AND ml.lab_group_id IS NULL;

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
        SUM(CASE WHEN la.id IS NOT NULL AND slr.grade IS NULL THEN 1 ELSE 0 END) > 0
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
  IF OLD.made_up_at IS NOT NULL AND NOT (NEW.made_up_at <=> OLD.made_up_at) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This make-up is already recorded.';
  END IF;
END$$

DELIMITER ;

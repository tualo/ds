
DELIMITER //

CREATE OR REPLACE FUNCTION `toCamelCase`(from_string VARCHAR(256) CHARACTER SET utf8mb4)
RETURNS LONGTEXT CHARACTER SET utf8mb4
DETERMINISTIC
NO SQL
BEGIN
    DECLARE result LONGTEXT CHARACTER SET utf8mb4 DEFAULT '';
    DECLARE current_char VARCHAR(1) CHARACTER SET utf8mb4;
    DECLARE char_pos INT DEFAULT 1;
    DECLARE word_start BOOLEAN DEFAULT TRUE;

    IF from_string IS NULL THEN
        RETURN NULL;
    END IF;

    -- Drop separators and uppercase word starts without changing the rest.
    WHILE char_pos <= CHAR_LENGTH(from_string) DO
        SET current_char = SUBSTRING(from_string, char_pos, 1);
        IF current_char REGEXP '(*UCP)^[[:alnum:]]$' THEN
            SET result = CONCAT(result, IF(word_start, UCASE(current_char), current_char));
            SET word_start = FALSE;
        ELSE
            SET word_start = TRUE;
        END IF;
        SET char_pos = char_pos + 1;
    END WHILE;

    RETURN result;
END//
DELIMITER ;
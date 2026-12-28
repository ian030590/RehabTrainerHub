-- Sensitive answers are no longer collected. Columns stay because the previous
-- Worker still writes them for a short time during deployment.
UPDATE app_users
SET nationality = NULL,
    chronic_diagnoses_json = NULL,
    smoking_status = NULL,
    smoking_frequency_json = NULL,
    alcohol_status = NULL,
    alcohol_frequency_json = NULL,
    profile_json = CASE WHEN json_valid(profile_json) THEN
      -- json_patch drops NULL members; an empty result becomes NULL.
      NULLIF(json_patch('{}', json_object(
        'ageRange', CASE WHEN json_type(profile_json, '$.ageRange') = 'text'
          THEN NULLIF(json_extract(profile_json, '$.ageRange'), '') END,
        'gender', CASE WHEN json_type(profile_json, '$.gender') = 'text'
          THEN NULLIF(json_extract(profile_json, '$.gender'), '') END
      )), '{}')
    END;

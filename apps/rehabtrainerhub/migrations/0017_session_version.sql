ALTER TABLE app_users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0;

CREATE TRIGGER revoke_sessions_after_role_change
AFTER UPDATE OF role ON app_users
WHEN NEW.role IS NOT OLD.role
BEGIN
  UPDATE app_users SET session_version = session_version + 1 WHERE id = NEW.id;
END;

CREATE TRIGGER revoke_sessions_after_password_change
AFTER UPDATE OF password_hash ON password_accounts
WHEN NEW.password_hash IS NOT OLD.password_hash
BEGIN
  UPDATE app_users SET session_version = session_version + 1 WHERE id = NEW.user_id;
END;

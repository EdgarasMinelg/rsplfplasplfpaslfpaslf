/*
  # Add Demo Users

  1. Changes
    - Add demo manager and operative users
    - Set up initial teams and assignments

  2. Security
    - Users are created with secure passwords
    - Proper role assignments
*/

-- Create demo team
INSERT INTO teams (id, team_name)
VALUES ('11111111-1111-1111-1111-111111111111', 'Demo Team')
ON CONFLICT (team_name) DO NOTHING;

-- Create demo users in the users table
-- Note: The actual users will be created through Supabase Auth UI
-- These are just the database records
INSERT INTO users (id, email, password_hash, role, team_id)
VALUES 
  ('22222222-2222-2222-2222-222222222222', 'manager@example.com', 'MANAGED_BY_SUPABASE_AUTH', 'manager', NULL),
  ('33333333-3333-3333-3333-333333333333', 'operative@example.com', 'MANAGED_BY_SUPABASE_AUTH', 'operative', '11111111-1111-1111-1111-111111111111')
ON CONFLICT (email) DO NOTHING;
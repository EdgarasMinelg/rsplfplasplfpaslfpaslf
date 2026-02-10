/*
  # Update Users Table Schema

  1. Changes
    - Remove password_hash column (now managed by Supabase Auth)
    - Add name column
    - Update constraints and policies

  2. Security
    - All authentication is now handled by Supabase Auth
    - Users table only stores additional user data
*/

-- Remove password_hash column and add name column
ALTER TABLE users
DROP COLUMN password_hash,
ADD COLUMN name text;

-- Update RLS policies to reflect auth changes
DROP POLICY IF EXISTS "Users can view their own data" ON users;
CREATE POLICY "Users can view their own data"
ON users
FOR SELECT
TO authenticated
USING (id = auth.uid());

DROP POLICY IF EXISTS "Managers can do everything with users" ON users;
CREATE POLICY "Managers can do everything with users"
ON users
FOR ALL
TO authenticated
USING (auth.jwt() ->> 'role' = 'manager');
/*
  # Fix Authentication System

  1. Changes
    - Add auth_id column to users table
    - Update RLS policies to use auth.uid()
    - Add performance indexes
    - Link users table with auth.users

  2. Security
    - Proper linking between auth.users and public.users
    - Updated RLS policies for better security
    - Role-based access control
*/

-- Add auth_id column if it doesn't exist
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'users' 
    AND column_name = 'auth_id'
  ) THEN
    ALTER TABLE users 
    ADD COLUMN auth_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Update RLS policies to use auth.uid()
DROP POLICY IF EXISTS "Users can view their own data" ON users;
CREATE POLICY "Users can view their own data"
ON users
FOR SELECT
TO authenticated
USING (auth_id = auth.uid());

DROP POLICY IF EXISTS "Managers can do everything with users" ON users;
CREATE POLICY "Managers can do everything with users"
ON users
FOR ALL
TO authenticated
USING ((SELECT role FROM users WHERE auth_id = auth.uid()) = 'manager');

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS users_auth_id_idx ON users(auth_id);
CREATE INDEX IF NOT EXISTS users_email_idx ON users(email);
CREATE INDEX IF NOT EXISTS users_role_idx ON users(role);
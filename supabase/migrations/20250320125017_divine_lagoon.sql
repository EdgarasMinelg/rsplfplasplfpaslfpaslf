/*
  # Initial Schema Setup for RSC App

  1. New Tables
    - `users`
      - `id` (uuid, primary key)
      - `email` (text, unique)
      - `password_hash` (text)
      - `role` (text, either 'manager' or 'operative')
      - `team_id` (uuid, foreign key to teams)
      - `created_at` (timestamp)

    - `teams`
      - `id` (uuid, primary key)
      - `team_name` (text, unique)

    - `jobs`
      - `id` (uuid, primary key)
      - `job_number` (text, unique)
      - `type` (text)
      - `address` (text)
      - `start_date` (date)
      - `end_date` (date)
      - `trukme` (integer)
      - `price` (numeric)
      - `vat` (numeric)
      - `grand_total` (numeric)
      - `status` (text, default: 'pending')
      - `actions` (text)
      - `created_at` (timestamp)

    - `jobs_teams` (Many-to-Many relationship)
      - `id` (uuid, primary key)
      - `job_id` (uuid, foreign key to jobs)
      - `team_id` (uuid, foreign key to teams)

    - `liveboard`
      - `id` (uuid, primary key)
      - `job_id` (uuid, foreign key to jobs)
      - `team_id` (uuid, foreign key to teams)
      - `progress` (integer, 0-100)
      - `last_updated` (timestamp)

    - `specification`
      - `id` (uuid, primary key)
      - `job_id` (uuid, foreign key to jobs)
      - `sor_code` (text)
      - `location` (text)
      - `notes` (text)
      - `description` (text)
      - `qt` (integer)
      - `liet_aprasymas` (text)
      - `trukme` (integer)
      - `type_of_works` (text)
      - `unit` (text)
      - `rate` (numeric)
      - `discount` (numeric)
      - `total` (numeric)
      - `before_pics` (boolean)
      - `after_near_pics` (boolean)
      - `after_far_pics` (boolean)
      - `after_pics` (boolean, computed)
      - `during_pics` (boolean)
      - `removed_pics` (boolean)

    - `schedule_long`
      - `sor_code` (text, primary key)
      - `short_desc` (text)
      - `full_desc` (text)
      - `unit` (text)
      - `price` (numeric)
      - `trukme` (integer)
      - `type_of_works` (text)
      - `liet_aprasymas` (text)

  2. Security
    - Enable RLS on all tables
    - Add policies for authenticated users based on their role
    - Managers can access all data
    - Operatives can only access their team's data

  3. Relationships
    - Users belong to Teams (Many-to-One)
    - Jobs have many Teams (Many-to-Many via jobs_teams)
    - Jobs have many Specifications (One-to-Many)
    - Jobs have one Liveboard entry per team (One-to-Many)
*/

-- Create teams table
CREATE TABLE IF NOT EXISTS teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_name text UNIQUE NOT NULL
);

ALTER TABLE teams ENABLE ROW LEVEL SECURITY;

-- Create users table
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL,
  team_id uuid REFERENCES teams(id) ON DELETE SET NULL,
  created_at timestamp DEFAULT now(),
  CONSTRAINT users_role_check CHECK (role IN ('manager', 'operative'))
);

ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Create jobs table
CREATE TABLE IF NOT EXISTS jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_number text UNIQUE NOT NULL,
  type text NOT NULL,
  address text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  trukme integer NOT NULL,
  price numeric(10,2) NOT NULL,
  vat numeric(10,2) NOT NULL,
  grand_total numeric(10,2) NOT NULL,
  status text DEFAULT 'pending',
  actions text,
  created_at timestamp DEFAULT now()
);

ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;

-- Create jobs_teams table (Many-to-Many)
CREATE TABLE IF NOT EXISTS jobs_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES jobs(id) ON DELETE CASCADE,
  team_id uuid REFERENCES teams(id) ON DELETE CASCADE
);

ALTER TABLE jobs_teams ENABLE ROW LEVEL SECURITY;

-- Create liveboard table
CREATE TABLE IF NOT EXISTS liveboard (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES jobs(id) ON DELETE CASCADE,
  team_id uuid REFERENCES teams(id) ON DELETE CASCADE,
  progress integer DEFAULT 0,
  last_updated timestamp DEFAULT now(),
  CONSTRAINT liveboard_progress_check CHECK (progress >= 0 AND progress <= 100)
);

ALTER TABLE liveboard ENABLE ROW LEVEL SECURITY;

-- Create specification table
CREATE TABLE IF NOT EXISTS specification (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES jobs(id) ON DELETE CASCADE,
  sor_code text NOT NULL,
  location text NOT NULL,
  notes text,
  description text NOT NULL,
  qt integer NOT NULL,
  liet_aprasymas text,
  trukme integer NOT NULL,
  type_of_works text NOT NULL,
  unit text NOT NULL,
  rate numeric(10,2) NOT NULL,
  discount numeric(10,2),
  total numeric(10,2) NOT NULL,
  before_pics boolean DEFAULT false,
  after_near_pics boolean DEFAULT false,
  after_far_pics boolean DEFAULT false,
  after_pics boolean GENERATED ALWAYS AS (after_near_pics AND after_far_pics) STORED,
  during_pics boolean DEFAULT false,
  removed_pics boolean DEFAULT false
);

ALTER TABLE specification ENABLE ROW LEVEL SECURITY;

-- Create schedule_long table
CREATE TABLE IF NOT EXISTS schedule_long (
  sor_code text PRIMARY KEY,
  short_desc text NOT NULL,
  full_desc text NOT NULL,
  unit text NOT NULL,
  price numeric(10,2) NOT NULL,
  trukme integer NOT NULL,
  type_of_works text NOT NULL,
  liet_aprasymas text NOT NULL
);

ALTER TABLE schedule_long ENABLE ROW LEVEL SECURITY;

-- RLS Policies

-- Teams policies
CREATE POLICY "Managers can do everything with teams"
  ON teams
  FOR ALL
  TO authenticated
  USING (auth.jwt() ->> 'role' = 'manager');

CREATE POLICY "Operatives can view their own team"
  ON teams
  FOR SELECT
  TO authenticated
  USING (id IN (
    SELECT team_id 
    FROM users 
    WHERE users.id = auth.uid()
  ));

-- Users policies
CREATE POLICY "Managers can do everything with users"
  ON users
  FOR ALL
  TO authenticated
  USING (auth.jwt() ->> 'role' = 'manager');

CREATE POLICY "Users can view their own data"
  ON users
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

-- Jobs policies
CREATE POLICY "Managers can do everything with jobs"
  ON jobs
  FOR ALL
  TO authenticated
  USING (auth.jwt() ->> 'role' = 'manager');

CREATE POLICY "Operatives can view jobs assigned to their team"
  ON jobs
  FOR SELECT
  TO authenticated
  USING (id IN (
    SELECT job_id 
    FROM jobs_teams 
    WHERE team_id IN (
      SELECT team_id 
      FROM users 
      WHERE users.id = auth.uid()
    )
  ));

-- Jobs_teams policies
CREATE POLICY "Managers can do everything with jobs_teams"
  ON jobs_teams
  FOR ALL
  TO authenticated
  USING (auth.jwt() ->> 'role' = 'manager');

CREATE POLICY "Operatives can view their team assignments"
  ON jobs_teams
  FOR SELECT
  TO authenticated
  USING (team_id IN (
    SELECT team_id 
    FROM users 
    WHERE users.id = auth.uid()
  ));

-- Liveboard policies
CREATE POLICY "Managers can do everything with liveboard"
  ON liveboard
  FOR ALL
  TO authenticated
  USING (auth.jwt() ->> 'role' = 'manager');

CREATE POLICY "Operatives can view and update their team's liveboard"
  ON liveboard
  FOR ALL
  TO authenticated
  USING (team_id IN (
    SELECT team_id 
    FROM users 
    WHERE users.id = auth.uid()
  ));

-- Specification policies
CREATE POLICY "Managers can do everything with specification"
  ON specification
  FOR ALL
  TO authenticated
  USING (auth.jwt() ->> 'role' = 'manager');

CREATE POLICY "Operatives can view and update specifications for their team's jobs"
  ON specification
  FOR ALL
  TO authenticated
  USING (job_id IN (
    SELECT job_id 
    FROM jobs_teams 
    WHERE team_id IN (
      SELECT team_id 
      FROM users 
      WHERE users.id = auth.uid()
    )
  ));

-- Schedule_long policies
CREATE POLICY "Everyone can view schedule_long"
  ON schedule_long
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Only managers can modify schedule_long"
  ON schedule_long
  FOR ALL
  TO authenticated
  USING (auth.jwt() ->> 'role' = 'manager');
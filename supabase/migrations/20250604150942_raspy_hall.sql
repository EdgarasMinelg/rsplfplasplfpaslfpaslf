/*
  # Add Parking Spots Table

  1. New Tables
    - `parking_spots`
      - `id` (uuid, primary key)
      - `name` (text)
      - `address` (text)
      - `latitude` (double precision)
      - `longitude` (double precision)
      - `type` (text: public | permit | private)
      - `notes` (text)
      - `added_by` (uuid, references users)
      - `created_at` (timestamptz)

  2. Security
    - Enable RLS
    - All authenticated users can read
    - Only authenticated users can insert
    - Only managers and spot creators can delete
*/

-- Create parking_spots table
CREATE TABLE IF NOT EXISTS public.parking_spots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  type text DEFAULT 'public',
  notes text,
  added_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE parking_spots ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Allow read access for all authenticated users"
  ON parking_spots
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Allow insert for authenticated users"
  ON parking_spots
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Allow delete for managers and spot creators"
  ON parking_spots
  FOR DELETE
  TO authenticated
  USING (
    (SELECT role FROM users WHERE id = auth.uid()) = 'manager'
    OR added_by = auth.uid()
  );
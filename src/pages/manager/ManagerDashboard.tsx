import React from 'react';
import { Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { ManagerHome } from './ManagerHome';
import { JobsList } from './JobsList';
import { NewJobPage } from './NewJobPage';
import { UsersList } from './UsersList';
import { Liveboard } from './Liveboard';
import { CodeTable } from './CodeTable';
import { JobDetails } from './JobDetails';
import { FileGenerator } from './FileGenerator';
import { AccountPage } from '../settings/AccountPage';
import { ManagerExtraSubmit } from './ManagerExtraSubmit';
import { ParkingManager } from './ParkingManager';
import { ArchiveManager } from './ArchiveManager';

export function ManagerDashboard() {
  return (
    <DashboardLayout role="manager">
      <Routes>
        <Route index element={<ManagerHome />} />
        <Route path="jobs" element={<JobsList />} />
        <Route path="jobs/new" element={<NewJobPage />} />
        <Route path="jobs/:jobId/generate-files" element={<FileGenerator />} />
        <Route path="users" element={<UsersList />} />
        <Route path="liveboard" element={<Liveboard />} />
        <Route path="parking" element={<ParkingManager />} />
        <Route path="code-table" element={<CodeTable />} />
        <Route path="job-details/:job_id" element={<JobDetails />} />
        <Route path="archive" element={<ArchiveManager />} />
        <Route path="account" element={<AccountPage role="manager" />} />
        <Route path="jobs/:jobId/submit-extra" element={<ManagerExtraSubmit />} />
      </Routes>
    </DashboardLayout>
  );
}
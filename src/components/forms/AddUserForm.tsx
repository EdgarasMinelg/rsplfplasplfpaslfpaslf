import React, { useState } from 'react';

interface AddUserFormProps {
  onSubmit: (data: {
    name: string;
    email: string;
    password: string;
    role: 'manager' | 'operative';
  }) => void;
  initialData?: {
    name: string;
    email: string;
    password: string;
    role: 'manager' | 'operative';
  };
}

export function AddUserForm({ onSubmit, initialData }: AddUserFormProps) {
  const [formData, setFormData] = useState({
    name: initialData?.name || '',
    email: initialData?.email || '',
    password: initialData?.password || '',
    role: initialData?.role || 'operative' as const,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="name" className="block text-sm">
          Name
        </label>
        <input
          id="name"
          type="text"
          className="input"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          required
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="email" className="block text-sm">
          Email
        </label>
        <input
          id="email"
          type="email"
          className="input"
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          required
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="password" className="block text-sm">
          Password
        </label>
        <input
          id="password"
          type="password"
          className="input"
          value={formData.password}
          onChange={(e) => setFormData({ ...formData, password: e.target.value })}
          required
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="role" className="block text-sm">
          Role
        </label>
        <select
          id="role"
          className="input"
          value={formData.role}
          onChange={(e) =>
            setFormData({
              ...formData,
              role: e.target.value as 'manager' | 'operative',
            })
          }
          required
        >
          <option value="operative">Operative</option>
          <option value="manager">Manager</option>
        </select>
      </div>

      <div className="flex justify-end space-x-2 pt-4">
        <button type="submit" className="btn btn-primary">
          {initialData ? 'Save Changes' : 'Add User'}
        </button>
      </div>
    </form>
  );
}
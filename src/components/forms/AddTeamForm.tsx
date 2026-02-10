import React from 'react';
import { Button } from '../ui/Button';

interface AddTeamFormProps {
  onSubmit: (data: {
    name: string;
    vehiclePlate: string;
    operativeIds: string[];
  }) => void;
  onCancel?: () => void;
  availableOperatives: Array<{ id: string; name: string }>;
  initialData?: {
    name: string;
    vehiclePlate: string;
    operativeIds: string[];
  };
  isEditing?: boolean;
}

export function AddTeamForm({ 
  onSubmit, 
  onCancel, 
  availableOperatives, 
  initialData,
  isEditing = false 
}: AddTeamFormProps) {
  const [formData, setFormData] = React.useState({
    name: initialData?.name || '',
    vehiclePlate: initialData?.vehiclePlate || '',
    operativeIds: initialData?.operativeIds || [] as string[],
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="name" className="block text-sm">
          Team Name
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
        <label htmlFor="vehiclePlate" className="block text-sm">
          Vehicle Number Plate
        </label>
        <input
          id="vehiclePlate"
          type="text"
          className="input"
          value={formData.vehiclePlate}
          onChange={(e) => setFormData({ ...formData, vehiclePlate: e.target.value })}
          required
        />
      </div>

      <div className="space-y-2">
        <label className="block text-sm">Assign Operatives</label>
        <div className="space-y-2 max-h-48 overflow-y-auto">
          {availableOperatives.map((operative) => (
            <label key={operative.id} className="flex items-center space-x-2">
              <input
                type="checkbox"
                value={operative.id}
                checked={formData.operativeIds.includes(operative.id)}
                onChange={(e) => {
                  const ids = e.target.checked
                    ? [...formData.operativeIds, operative.id]
                    : formData.operativeIds.filter((id) => id !== operative.id);
                  setFormData({ ...formData, operativeIds: ids });
                }}
                className="rounded border-border bg-muted"
              />
              <span>{operative.name}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="flex justify-end space-x-2 pt-4">
        {isEditing ? (
          <>
            <Button type="button" variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Confirm Changes
            </Button>
          </>
        ) : (
          <Button type="submit" variant="primary">
            Create Team
          </Button>
        )}
      </div>
    </form>
  );
}
import React, { useState, useEffect } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { useAuth } from '../context/AuthContext';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({ isOpen, onClose }) => {
  const { user, updateUserProfile } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && user) {
      setDisplayName(user.displayName || '');
      setPhotoURL(user.photoURL || '');
      setError(null);
    }
  }, [isOpen, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await updateUserProfile({
        displayName: displayName.trim(),
        photoURL: photoURL.trim() || undefined,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full h-10 px-3 rounded-control bg-[var(--bg-subtle)] border border-[var(--border-hairline)] focus:border-[var(--accent)] text-[var(--text-primary)] text-[14px] outline-none';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Edit profile" maxWidthClass="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-control bg-[var(--danger-soft)] border border-[var(--danger)]/40 text-[var(--danger)] text-[13px]">
            {error}
          </div>
        )}
        <div className="space-y-1.5">
          <label htmlFor="displayName" className="text-[13px] font-medium text-[var(--text-secondary)]">
            Display name
          </label>
          <input
            id="displayName"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className={inputClass}
            placeholder="Your name"
            required
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="photoURL" className="text-[13px] font-medium text-[var(--text-secondary)]">
            Avatar URL
          </label>
          <input
            id="photoURL"
            type="url"
            value={photoURL}
            onChange={(e) => setPhotoURL(e.target.value)}
            className={inputClass}
            placeholder="https://example.com/avatar.jpg"
          />
          <p className="text-[12px] text-[var(--text-muted)]">
            Leave empty to use default initials avatar.
          </p>
        </div>
        <div className="flex justify-center gap-2.5 pt-4 border-t border-[var(--border-hairline)]">
          <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={loading}>
            {loading ? 'Saving...' : 'Save changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

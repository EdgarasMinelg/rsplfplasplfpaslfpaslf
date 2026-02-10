// src/pages/documents/RiskAsMethodStat.tsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, BarChart3, Download, Eye, Search } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';

type StorageFile = {
  name: string;
  id: string;
  metadata: { size?: number | string };
};

export function RiskAsMethodStat() {
  const navigate = useNavigate();
  const [files, setFiles] = useState<StorageFile[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [showModal, setShowModal] = useState<boolean>(false);
  const [modalUrl, setModalUrl] = useState<string>('');

  // Fetch the 2 Void RAMS files on mount
  useEffect(() => {
    async function fetchFiles() {
      setLoading(true);
      const { data, error } = await supabase.storage
        .from('job-images')
        .list('DOCUMENTS/4. Void Risk Assessment and Method Statement', {
          limit: 50,
          sortBy: { column: 'name', order: 'asc' },
        });
      if (error) {
        console.error('Error loading RAMS docs:', error);
      } else {
        setFiles(data);
      }
      setLoading(false);
    }
    fetchFiles();
  }, []);

  // Download blob and return object URL
  const fetchBlobUrl = async (fileName: string): Promise<string | null> => {
    const path = `DOCUMENTS/4. Void Risk Assessment and Method Statement/${fileName}`;
    const { data, error } = await supabase
      .storage
      .from('job-images')
      .download(path);
    if (error) {
      console.error('Error fetching file blob:', error);
      return null;
    }
    return URL.createObjectURL(data);
  };

  // View in modal
  const handleView = async (fileName: string) => {
    const url = await fetchBlobUrl(fileName);
    if (url) {
      setModalUrl(url);
      setShowModal(true);
    }
  };

  // Trigger download
  const handleDownload = async (fileName: string) => {
    const url = await fetchBlobUrl(fileName);
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Close modal and revoke URL
  const closeModal = () => {
    URL.revokeObjectURL(modalUrl);
    setModalUrl('');
    setShowModal(false);
  };

  // Human-readable file size
  const formatSize = (raw?: number | string) => {
    const size = typeof raw === 'string' ? parseInt(raw, 10) : raw || 0;
    if (size === 0) return '0 Bytes';
    const i = Math.floor(Math.log(size) / Math.log(1024));
    const units = ['Bytes', 'KB', 'MB', 'GB'];
    return `${(size / Math.pow(1024, i)).toFixed(2)} ${units[i]}`;
  };

  // Filter by search term
  const displayedFiles = files.filter(file =>
    file.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background pt-6 p-4 safe-area">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center space-x-4">
          <Button
            variant="ghost"
            onClick={() => navigate('/documents')}
            leftIcon={<ArrowLeft size={20} />}
          >
            Back to Documents
          </Button>
          <div className="flex items-center space-x-3">
            <BarChart3 className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold text-foreground">
              Risk Assessment & Method Statements
            </h1>
          </div>
        </div>

        {/* Search */}
        <div className="relative bg-card border border-border rounded-lg p-6">
          <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-muted-foreground" size={20} />
          <input
            type="text"
            placeholder="Search risk assessments..."
            className="input pl-12 w-full text-black placeholder-black"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>

        {/* Documents Grid */}
        {loading ? (
          <div className="text-center text-muted-foreground">
            Loading documents…
          </div>
        ) : (
          <div>
            <h2 className="text-2xl font-semibold text-foreground mb-4">
              Void RAMS Documents
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {displayedFiles.map((file, idx) => {
                const ext = file.name.split('.').pop()?.toUpperCase() || '';
                const title = file.name.replace(/\.[^/.]+$/, '');
                return (
                  <div
                    key={idx}
                    className="bg-card border border-border rounded-lg p-6 space-y-4"
                  >
                    <div>
                      <h3 className="text-xl font-semibold text-foreground mb-2">
                        {title}
                      </h3>
                      <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
                        <span className="bg-primary/10 text-primary px-2 py-1 rounded">
                          {ext}
                        </span>
                        <span>{formatSize(file.metadata?.size)}</span>
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleView(file.name)}
                        leftIcon={<Eye size={16} />}
                        className="flex-1"
                      >
                        View
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleDownload(file.name)}
                        leftIcon={<Download size={16} />}
                        className="flex-1"
                      >
                        Download
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* PDF Preview Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg w-3/4 h-3/4 p-4 relative">
              <Button
                variant="ghost"
                onClick={closeModal}
                className="absolute top-2 right-2"
              >
                Close
              </Button>
              <iframe
                src={modalUrl}
                className="w-full h-full"
                title="RAMS Preview"
              />
            </div>
          </div>
        )}

        {/* Safety Notice */}
        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4">
          <p className="text-sm text-foreground">
            <strong>Important:</strong> All work activities must have appropriate risk assessments
            and method statements in place before commencing. Ensure you understand and follow
            all safety procedures outlined in these documents.
          </p>
        </div>
      </div>
    </div>
  );
}

export default RiskAsMethodStat;

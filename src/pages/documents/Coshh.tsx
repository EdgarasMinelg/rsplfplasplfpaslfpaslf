// src/pages/documents/Coshh.tsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, AlertTriangle, Download, Eye, Search } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';

type StorageFile = {
  name: string;
  id: string;
  metadata: { size?: number | string };
};

export function Coshh() {
  const navigate = useNavigate();
  const [files, setFiles] = useState<StorageFile[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [showModal, setShowModal] = useState<boolean>(false);
  const [modalUrl, setModalUrl] = useState<string>('');

  // fetch the 28 COSHH files on mount
  useEffect(() => {
    async function fetchFiles() {
      setLoading(true);
      const { data, error } = await supabase.storage
        .from('job-images')
        .list('DOCUMENTS/3. COSHH Assessment List', {
          limit: 200,
          sortBy: { column: 'name', order: 'asc' },
        });
      if (error) {
        console.error('Error loading COSHH docs:', error);
      } else {
        setFiles(data);
      }
      setLoading(false);
    }
    fetchFiles();
  }, []);

  // download blob and return object URL
  const fetchBlobUrl = async (fileName: string): Promise<string | null> => {
    const path = `DOCUMENTS/3. COSHH Assessment List/${fileName}`;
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

  // view in modal
  const handleView = async (fileName: string) => {
    const url = await fetchBlobUrl(fileName);
    if (url) {
      setModalUrl(url);
      setShowModal(true);
    }
  };

  // trigger download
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

  const closeModal = () => {
    URL.revokeObjectURL(modalUrl);
    setModalUrl('');
    setShowModal(false);
  };

  // format bytes
  const formatSize = (raw?: number | string) => {
    const size = typeof raw === 'string' ? parseInt(raw, 10) : raw || 0;
    if (!size) return '0 Bytes';
    const i = Math.floor(Math.log(size) / Math.log(1024));
    const units = ['Bytes', 'KB', 'MB', 'GB'];
    return `${(size / Math.pow(1024, i)).toFixed(2)} ${units[i]}`;
  };

  // filter by name or extension
  const displayedFiles = files.filter(file =>
    file.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const emergencyContacts = [
    {
      name: 'Jethro Van Biljon',
      title: 'Health and Safety Officer',
      phone: 'Mobile: 07803 708411',
      email: 'jethro@rs-construction.com',
    },
    {
      name: 'Povilas Zibuda',
      title: 'Manager',
      phone: 'Mobile: +44 747 2171777',
      email: 'povilas@rs-construction.com',
    },
    {
      name: 'RS Construction And Property Services Office',
      title: '',
      phone: 'Mobile: 02074732842',
      email: 'info@rs-construction.com',
    },
  ];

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
            <AlertTriangle className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold text-foreground">
              COSHH Documentation
            </h1>
          </div>
        </div>

        {/* Description */}
        <div className="bg-card border border-border rounded-lg p-6">
          <p className="text-muted-foreground">
            Control of Substances Hazardous to Health (COSHH) documentation and safety procedures.
            Access risk assessments, safety data sheets, emergency procedures, and training materials
            to ensure safe handling of hazardous substances.
          </p>
        </div>

        {/* Emergency Contacts */}
        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-6">
          <h2 className="text-xl font-semibold text-foreground mb-4 flex items-center">
            <AlertTriangle className="h-5 w-5 text-red-500 mr-2" />
            Emergency Contacts
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {emergencyContacts.map((contact, idx) => (
              <div key={idx} className="bg-background/50 rounded-lg p-4">
                <h3 className="font-semibold text-foreground text-sm">
                  {contact.name}
                </h3>
                {contact.title && (
                  <p className="text-sm text-muted-foreground">
                    {contact.title}
                  </p>
                )}
                <p className="text-sm font-mono text-primary">
                  {contact.phone}
                </p>
                <p className="text-xs text-muted-foreground">{contact.email}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={20} />
          <input
            type="text"
            placeholder="Search COSHH documents..."
            className="input pl-10 w-full text-black placeholder-black"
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
              COSHH Documents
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
                title="COSHH Document Preview"
              />
            </div>
          </div>
        )}

        {/* Safety Notice */}
        <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4">
          <p className="text-sm text-foreground">
            <strong>Safety Reminder:</strong> Always read and understand the relevant COSHH
            documentation before handling any hazardous substances. When in doubt, consult
            your supervisor or the Safety Officer.
          </p>
        </div>
      </div>
    </div>
  );
}

export default Coshh;

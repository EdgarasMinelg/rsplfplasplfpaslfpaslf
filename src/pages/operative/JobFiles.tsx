import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Upload, File, X, Image as ImageIcon, Eye } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

interface FileWithPreview {
  id: string;
  name: string;
  customName: string;
  type: string;
  size: number;
  uploadedAt: Date;
  url: string;
  file?: File;
  isUploading?: boolean;
  uploadError?: string;
}

export function JobFiles() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();

  // File list state
  const [files, setFiles] = useState<FileWithPreview[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [jobMeta, setJobMeta] = useState<{
    jobYear: string;
    jobMonth: string;
    jobType: string;
  } | null>(null);

  // Drag & drop / selection
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Inline upload form state
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [isSubmittingUpload, setIsSubmittingUpload] = useState(false);

  // Preview overlay
  const [previewFile, setPreviewFile] = useState<FileWithPreview | null>(null);

  /** Fetch job metadata (year, month, type) */
  useEffect(() => {
    if (!jobId) return;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('jobs')
          .select('start_date, type')
          .eq('id', jobId)
          .single();
        if (error) throw error;
        if (!data?.start_date || !data?.type) throw new Error('Invalid job data');

        const d = new Date(data.start_date);
        setJobMeta({
          jobYear: d.getFullYear().toString(),
          jobMonth: String(d.getMonth() + 1).padStart(2, '0'),
          jobType: data.type,
        });
      } catch (err: any) {
        console.error('Error fetching job meta:', err);
        toast.error('Failed to load job metadata');
      }
    })();
  }, [jobId]);

  /** Load existing files once jobMeta is ready */
  useEffect(() => {
    if (!jobMeta || !jobId) return;
    (async () => {
      try {
        setIsLoading(true);
        const path = `${jobMeta.jobYear}/${jobMeta.jobMonth}/${jobMeta.jobType}/${jobId}/files/`;
        const { data: list, error } = await supabase.storage
          .from('job-images')
          .list(path);
        if (error) throw error;

        const withUrls = await Promise.all(
          (list || []).map(async (f) => {
            const { data: publicUrlData } = supabase
              .storage
              .from('job-images')
              .getPublicUrl(`${path}${f.name}`);
            return {
              id: f.id,
              name: f.name,
              customName: f.name,
              type: f.metadata?.mimetype || 'application/octet-stream',
              size: f.metadata?.size || 0,
              uploadedAt: new Date(f.created_at),
              url: publicUrlData.publicUrl,
            } as FileWithPreview;
          })
        );

        setFiles(withUrls);
      } catch (err: any) {
        console.error('Error loading files:', err);
        toast.error(`Failed to load files: ${err.message}`);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [jobMeta, jobId]);

  /** Keep customName in sync when a new file is selected */
  useEffect(() => {
    if (selectedFile) setCustomName(selectedFile.name);
    else setCustomName('');
  }, [selectedFile]);

  /** Handle drag & drop */
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) {
      setSelectedFile(f);
      setShowUploadModal(true);
    }
  };

  /** Handle manual file selection */
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      setSelectedFile(f);
      setShowUploadModal(true);
    }
  };

  /** Core upload logic */
  const handleUpload = async (file: File, name: string) => {
    if (!jobMeta || !jobId) {
      toast.error('Missing job information');
      return;
    }
    const toastId = toast.loading('Uploading file...');
    try {
      const ext = file.name.split('.').pop() || '';
      const finalName = name.endsWith(`.${ext}`) ? name : `${name}.${ext}`;
      const path = `${jobMeta.jobYear}/${jobMeta.jobMonth}/${jobMeta.jobType}/${jobId}/files/${finalName}`;
      const tempId = `temp-${Date.now()}`;
      const tempUrl = URL.createObjectURL(file);

      // Optimistically add
      setFiles((prev) => [
        ...prev,
        {
          id: tempId,
          name: finalName,
          customName: finalName,
          type: file.type,
          size: file.size,
          uploadedAt: new Date(),
          url: tempUrl,
          file,
          isUploading: true,
        },
      ]);

      // Upload to storage
      const { data: upData, error: upErr } = await supabase
        .storage
        .from('job-images')
        .upload(path, file, { cacheControl: '3600', upsert: false });
      if (upErr) throw upErr;

      // Get public URL
      const { data: pub } = supabase
        .storage
        .from('job-images')
        .getPublicUrl(path);

      // Replace temp entry
      setFiles((prev) =>
        prev.map((f) =>
          f.id === tempId
            ? { ...f, id: upData.path, url: pub.publicUrl, isUploading: false }
            : f
        )
      );

      toast.dismiss(toastId);
      toast.success('File uploaded successfully');
    } catch (err: any) {
      console.error('Upload error:', err);
      toast.dismiss(toastId);
      toast.error(`Upload failed: ${err.message}`);
      // Remove the temp entry
      setFiles((prev) => prev.filter((f) => f.file !== file));
    }
  };

  /** Handle upload form submission */
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !customName.trim()) {
      toast.error('Please provide both a file and a name');
      return;
    }
    setIsSubmittingUpload(true);
    try {
      await handleUpload(selectedFile, customName.trim());
      setShowUploadModal(false);
      setSelectedFile(null);
    } catch (err) {
      console.error('Upload failed:', err);
      // toast.error already handled in handleUpload
    } finally {
      setIsSubmittingUpload(false);
    }
  };

  /** Delete a file */
  const handleDelete = async (f: FileWithPreview) => {
    if (!jobMeta || !jobId) return;
    try {
      const path = `${jobMeta.jobYear}/${jobMeta.jobMonth}/${jobMeta.jobType}/${jobId}/files/${f.name}`;
      const { error } = await supabase
        .storage
        .from('job-images')
        .remove([path]);
      if (error) throw error;
      setFiles((prev) => prev.filter((x) => x.id !== f.id));
      toast.success('File deleted successfully');
    } catch (err: any) {
      console.error('Delete error:', err);
      toast.error(`Failed to delete: ${err.message}`);
    }
  };

  if (!jobId) {
    return (
      <div className="p-4 text-red-600 text-center">
        ❌ Job ID is missing from the URL. Please return to the job list.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center space-x-4">
        <Button
          variant="ghost"
          onClick={() => navigate(-1)}
          leftIcon={<ArrowLeft size={20} />}
        >
          Go Back
        </Button>
        <h1 className="text-2xl font-bold">Job Files</h1>
      </div>

      {/* Upload Area */}
      <div
        className={`border-2 border-dashed rounded-lg p-8 text-center ${
          isDragging ? 'border-primary bg-primary/5' : 'border-border'
        }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          type="file"
          id="fileUpload"
          className="hidden"
          onChange={handleFileSelect}
          accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
        />
        <label htmlFor="fileUpload" className="cursor-pointer block">
          <Upload className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
          <p className="text-lg mb-2">Drag and drop files here, or click to select files</p>
          <p className="text-sm text-muted-foreground">
            Supported files: Images, PDFs, and Documents
          </p>
        </label>
      </div>

      {/* Files List */}
      {files.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">Files</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {files.map((file) => (
              <div key={file.id} className="bg-card border border-border rounded-lg p-4">
                <div className="flex items-center space-x-3">
                  {file.type.startsWith('image/') ? (
                    <ImageIcon className="h-6 w-6 text-primary" />
                  ) : (
                    <File className="h-6 w-6 text-primary" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{file.customName}</p>
                    <p className="text-sm text-muted-foreground">
                      {new Date(file.uploadedAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center space-x-2">
                    {file.isUploading ? (
                      <div className="animate-pulse">
                        <Upload size={20} className="text-primary" />
                      </div>
                    ) : (
                      <>
                      <button
                      onClick={() => {
                        // If it's a PDF, open in a new tab instead of the inline iframe
                        if (
                          file.type === 'application/pdf' ||
                          file.name.toLowerCase().endsWith('.pdf')
                        ) {
                          window.open(file.url, '_blank');
                        } else {
                          setPreviewFile(file);
                        }
                      }}
                      className="p-2 hover:bg-muted rounded-full"
                    >
                      <Eye size={20} className="text-muted-foreground" />
                    </button>                    
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inline Upload Form */}
      {showUploadModal && selectedFile && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-card border border-border rounded-lg p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold">Upload File</h2>
              <button onClick={() => setShowUploadModal(false)}>
                <X size={20} className="text-muted-foreground" />
              </button>
            </div>
            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-sm font-medium">File Name</label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="input w-full"
                  required
                />
              </div>
              <div className="bg-muted/30 p-4 rounded-lg">
                <p className="text-sm text-muted-foreground">
                  Selected file: {selectedFile.name}
                </p>
                <p className="text-sm text-muted-foreground">
                  Size: {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
              <div className="flex justify-end space-x-2 pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowUploadModal(false)}
                  disabled={isSubmittingUpload}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmittingUpload || !customName.trim()}
                >
                  {isSubmittingUpload ? 'Uploading...' : 'Upload'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inline Preview Overlay */}
      {previewFile && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-card border border-border rounded-lg p-6 w-full max-w-3xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold">{previewFile.customName}</h2>
              <button onClick={() => setPreviewFile(null)}>
                <X size={20} className="text-muted-foreground" />
              </button>
            </div>
            <div className="space-y-4">
              {previewFile.type.startsWith('image/') ? (
                <img
                  src={previewFile.url}
                  alt={previewFile.name}
                  className="max-w-full h-auto rounded-lg"
                />
              ) : (
                <iframe
                  src={previewFile.url}
                  className="w-full h-[500px] rounded-lg"
                  title={previewFile.name}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default JobFiles;
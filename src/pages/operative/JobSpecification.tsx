import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronDown, Upload, Trash2, FileText, Eye } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { toast } from 'react-hot-toast';
import imageCompression from 'browser-image-compression';
import { CLEANING_CODES, CleaningStatus } from '../../lib/constants';



// -------------------- Interfaces --------------------
interface SORCode {
  codeNumber: number;            // ★ newly added
  code: string;
  specificationId: string;
  description: string;
  location: string;
  quantity: string;
  unit: string;
  surveyornotes: string;
  liet_aprasymas: string;
  op_note: string;
  images: {
    before: boolean;
    during: boolean;
    afterNear: boolean;
    afterFar: boolean;
  };
  isComplete: boolean;
}

interface Location {
  name: string;
  sorCodes: SORCode[];
}

interface JobDetails {
  jobNumber: string;
  address: string;
  keysafeCode: string;
  surveyor: string;
  type: string;
  additionalInfo: string;
  op_notebook: string;
  startDate: string;
  jobYear: string;
  jobMonth: string;
  locations: Location[];
  endStatus: CleaningStatus;
}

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
}

// -------------------- Helper Functions --------------------
/** Keep track of each code’s original index when sorting */
const sortSorCodesKeepIndex = (
  sorCodes: SORCode[]
): { sor: SORCode; originalIndex: number }[] =>
  sorCodes
    .map((s, idx) => ({ sor: s, originalIndex: idx }))
    .sort((a, b) => {
      // first, unfinished (false) before finished (true)
      if (a.sor.isComplete !== b.sor.isComplete) {
        return a.sor.isComplete ? 1 : -1;
      }
      // then within each group sort by codeNumber ascending
      return a.sor.codeNumber - b.sor.codeNumber;
    });
    
// 🚀 SAFE ON-DEMAND IMAGE CHECK - Only when needed
const checkAllImagesForSpec = async (specId: string, jobDetails: JobDetails, jobId: string): Promise<{
  before: boolean;
  during: boolean;
  afterNear: boolean;
  afterFar: boolean;
}> => {
// Get current state from database instead of storage
try {
  const { data: specData, error } = await supabase
    .from('specification')
    .select('before_pics, after_near_pics, after_far_pics')
    .eq('id', specId)
    .single();
  
  if (error || !specData) {
    return { before: false, during: false, afterNear: false, afterFar: false };
  }
  
  return {
    before: Boolean(specData.before_pics),
    during: false, // Keep as false to avoid storage calls
    afterNear: Boolean(specData.after_near_pics),
    afterFar: Boolean(specData.after_far_pics)
  };
} catch (error) {
  console.error('Error checking image status:', error);
  return { before: false, during: false, afterNear: false, afterFar: false };
}
};


const compressionOptions = {
  maxSizeMB: 0.4, // 🚀 iOS 18 FIX: Reduced from 0.6 to 0.4
  maxWidthOrHeight: 1920,
  useWebWorker: true,
  initialQuality: 0.75, // 🚀 iOS 18 FIX: Reduced from 0.8 to 0.75
  maxIteration: 10, // 🚀 iOS 18 FIX: Limit iterations to prevent memory buildup
};


function hasMissingAfterPics(locations: Location[]): boolean {
  return locations.some(loc =>
    loc.sorCodes.some(s =>
      !s.images.afterNear || !s.images.afterFar
    )
  );
}
function countMissingAfterPics(locations: Location[]): number {
  return locations.reduce(
    (acc, loc) =>
      acc +
      loc.sorCodes.filter(s => !s.images.afterNear || !s.images.afterFar).length,
    0
  );
}


// -------------------- Modal Components --------------------


const AddNoteModal: React.FC<{
  currentNote: string;
  onConfirm: (note: string) => void;
  onCancel: () => void;
}> = ({ currentNote, onConfirm, onCancel }) => {
  const [noteText, setNoteText] = useState(currentNote);
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-60 z-50 p-4 overflow-y-auto">
      <div className="bg-black border border-red-500 p-4 rounded-md w-11/12 max-w-md">
        <h2 className="text-xl text-red-500 mb-4">Add Operative Note</h2>
        <textarea
          className="w-full p-2 rounded border border-red-500 bg-black text-white"
          rows={4}
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder="Enter your note..."
        />
        <div className="flex justify-end mt-4 gap-2">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={() => onConfirm(noteText)}>Confirm</Button>
        </div>
      </div>
    </div>
  );
};

const RemoveCodeModalCustom: React.FC<{
  onConfirm: (reason: string, file: File) => void;
  onCancel: () => void;
}> = ({ onConfirm, onCancel }) => {
  const [reason, setReason] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-60 z-50 p-4 overflow-y-auto">
      <div className="bg-black border border-red-500 p-4 rounded-md w-11/12 max-w-md">
        <h2 className="text-xl text-red-500 mb-4">
          Please provide a reason for removing this SOR code. This action cannot be undone.
        </h2>
        <textarea
          className="w-full p-2 rounded border border-red-500 bg-black text-white"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Enter reason..."
        />
        <input
          type="file"
          accept="image/*"
          onChange={(e) => {
            if (e.target.files && e.target.files[0]) {
              setSelectedFile(e.target.files[0]);
            }
          }}
          className="mt-2"
        />
        <div className="flex justify-end mt-4 gap-2">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (!reason.trim() || !selectedFile) {
                alert('Please provide both a reason and an image.');
                return;
              }
              onConfirm(reason, selectedFile);
            }}
          >
            Confirm
          </Button>
        </div>
      </div>
    </div>
  );
};

const ImagePreviewModal: React.FC<{
  images: string[];
  currentIndex: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}> = ({ images, currentIndex, onClose, onPrev, onNext }) => {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-80 z-50 p-4 overflow-y-auto">
      <div className="relative">
        <img
          src={images[currentIndex]}
          alt={`Preview ${currentIndex + 1}`}
          className="max-w-full max-h-screen rounded-lg"
        />
        <button onClick={onClose} className="absolute top-2 right-2 p-2 text-white text-2xl">
          ×
        </button>
        {currentIndex > 0 && (
          <button
            onClick={onPrev}
            className="absolute left-2 top-1/2 transform -translate-y-1/2 p-2 text-white text-2xl"
          >
            ‹
          </button>
        )}
        {currentIndex < images.length - 1 && (
          <button
            onClick={onNext}
            className="absolute right-2 top-1/2 transform -translate-y-1/2 p-2 text-white text-2xl"
          >
            ›
          </button>
        )}
      </div>
    </div>
  );
};

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpload: (file: File, customName: string) => void;
  selectedFile: File | null;
}
const UploadModal: React.FC<UploadModalProps> = ({ isOpen, onClose, onUpload, selectedFile }) => {
  const [customName, setCustomName] = useState('');
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-60 z-50 p-4 overflow-y-auto">
      <div className="bg-black border border-red-500 p-4 rounded-md w-11/12 max-w-md">
        <h2 className="text-xl text-red-500 mb-4">Upload Document</h2>
        {selectedFile && (
          <div className="mb-2">
            <p className="text-sm text-white">Selected File: {selectedFile.name}</p>
          </div>
        )}
        <input
          type="text"
          className="w-full p-2 rounded border border-red-500 bg-black text-white mb-2"
          placeholder="Enter custom name for file"
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (selectedFile && customName.trim() !== '') {
                onUpload(selectedFile, customName);
                onClose();
              } else {
                alert('Please enter a custom name for the file.');
              }
            }}
          >
            Upload
          </Button>
        </div>
      </div>
    </div>
  );
};

interface DuringUploadModalProps {
  isOpen: boolean;
  files: File[];
  onConfirm: (files: File[]) => void;
  onCancel: () => void;
  onRemove: (index: number) => void;
}
const DuringUploadModal: React.FC<DuringUploadModalProps> = ({
  isOpen,
  files,
  onConfirm,
  onCancel,
  onRemove,
}) => {
// 🚀 iOS 18 FIX: Aggressive ObjectURL cleanup
  const previewUrlsRef = React.useRef<Map<number, string>>(new Map());
  
  React.useEffect(() => {
    // Cleanup on unmount
    return () => {
      previewUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
      previewUrlsRef.current.clear();
    };
  }, []);
  
// 🚀 iOS 18 FIX: Cleanup when files change + Pre-create URLs for instant preview
  React.useEffect(() => {
    // Pre-create all ObjectURLs immediately for instant preview
    files.forEach((file, index) => {
      if (!previewUrlsRef.current.has(index)) {
        const url = URL.createObjectURL(file);
        previewUrlsRef.current.set(index, url);
      }
    });
    
    // Revoke URLs that are no longer needed
    const currentIndexes = new Set(files.map((_, i) => i));
    previewUrlsRef.current.forEach((url, index) => {
      if (!currentIndexes.has(index)) {
        URL.revokeObjectURL(url);
        previewUrlsRef.current.delete(index);
      }
    });
  }, [files]);
  
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-black bg-opacity-60 z-50 p-4 overflow-y-auto">
      <div className="bg-black border border-red-500 p-4 rounded-md w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl text-red-500 mb-4">Preview DURING Images</h2>
        <div className="grid grid-cols-4 gap-2 max-h-[60vh] overflow-y-auto pr-2">
{files.map((file, index) => {
            // 🚀 iOS 18 FIX: Get pre-created ObjectURL (created in useEffect)
            const previewUrl = previewUrlsRef.current.get(index) || URL.createObjectURL(file);
            return (
              <div key={index} className="relative w-24 h-24">
                <img
                  src={previewUrl}
                  alt={`Preview ${index + 1}`}
                  className="object-cover w-full h-full rounded"
                />
                <button
                  onClick={() => {
                    // 🚀 iOS 18 FIX: Immediate cleanup before remove
                    const url = previewUrlsRef.current.get(index);
                    if (url) {
                      URL.revokeObjectURL(url);
                      previewUrlsRef.current.delete(index);
                    }
                    onRemove(index);
                  }}
                  className="absolute top-0 right-0 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center"
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
        <div className="flex justify-end mt-4 gap-2">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={() => onConfirm(files)} disabled={files.length === 0}>
            Confirm Upload
          </Button>
        </div>
      </div>
    </div>
  );
};

interface UploadProgressProps {
  current: number;
  total: number;
}
const UploadProgressModal: React.FC<UploadProgressProps> = ({ current, total }) => {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-60 z-50 p-4 overflow-y-auto">
      <div className="bg-black border border-red-500 p-4 rounded-md w-full max-w-md max-h-[80vh] overflow-y-auto">
        <h2 className="text-xl text-red-500 mb-4">Uploading Images</h2>
        <p className="text-white">
          Uploading {current} of {total}
        </p>
        <div className="mt-4 flex justify-center">
          <LoadingSpinner size="lg" />
        </div>
      </div>
    </div>
  );
};

interface FailedUpload {
  file: File;
  error: string;
}
interface UploadResultProps {
  successCount: number;
  failed: FailedUpload[];
  onClose: () => void;
  onRetry: (failedFiles: File[]) => void;
}
const UploadResultModal: React.FC<UploadResultProps> = ({
  successCount,
  failed,
  onClose,
  onRetry,
}) => {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-60 z-50 p-4 overflow-y-auto">
      <div className="bg-black border border-red-500 p-4 rounded-md w-full max-w-md max-h-[80vh] overflow-y-auto">
        {failed.length === 0 ? (
          <>
            <h2 className="text-xl text-green-500 mb-4">Upload Complete</h2>
            <p className="text-white">All images uploaded successfully.</p>
          </>
        ) : (
          <>
            <h2 className="text-xl text-yellow-500 mb-4">Upload Completed with Errors</h2>
            <p className="text-white">
              {successCount} succeeded, {failed.length} failed.
            </p>
            <div className="mt-4">
              <h3 className="text-lg text-red-500 mb-2">Failed Images:</h3>
              <div className="grid grid-cols-4 gap-2 max-h-[40vh] overflow-y-auto">
                {failed.map((f, index) => {
                  const previewUrl = URL.createObjectURL(f.file);
                  return (
                    <div key={index} className="relative w-24 h-24">
                      <img
                        src={previewUrl}
                        alt={`Failed ${index + 1}`}
                        className="object-cover w-full h-full rounded"
                      />
                      <div className="absolute bottom-0 left-0 bg-red-500 text-white text-xs p-1">
                        {f.error}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
        <div className="flex justify-end mt-4 gap-2">
          {failed.length > 0 && (
            <Button onClick={() => onRetry(failed.map((f) => f.file))} variant="secondary">
              Retry Failed
            </Button>
          )}
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
};

// -------------------- Main Component: JobSpecification --------------------
interface UploadProgress {
  current: number;
  total: number;
  failed: FailedUpload[];
}

export function JobSpecification() {
  const navigate = useNavigate();
  const { jobId } = useParams();

  if (!jobId) {
    return <div className="text-red-500 p-4">No job selected.</div>;
  }

  // Primary state
  const [sendingCleanStatus, setSendingCleanStatus] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [jobDetails, setJobDetails] = useState<JobDetails | null>(null);
  const [expandedLocations, setExpandedLocations] = useState<string[]>([]);
  const [isEditingJobNotes, setIsEditingJobNotes] = useState(false);
  const [jobNotesDraft, setJobNotesDraft] = useState('');

  // Upload and modal states
  const [uploadModal, setUploadModal] = useState<{
    isOpen: boolean;
    type: 'before' | 'during' | 'afterNear' | 'afterFar';
    locationIndex: number;
    sorIndex: number;
  } | null>(null);
  const [showAddNoteModal, setShowAddNoteModal] = useState<{
    isOpen: boolean;
    locationIndex: number;
    sorIndex: number;
  } | null>(null);
  const [showRemoveCodeModal, setShowRemoveCodeModal] = useState<{
    isOpen: boolean;
    locationIndex: number;
    sorIndex: number;
    code: string;
  } | null>(null);
  const [expandedViewImages, setExpandedViewImages] = useState<{
    locationIndex: number;
    sorIndex: number;
  } | null>(null);
  const [viewImages, setViewImages] = useState<{
    before: string[];
    during: string[];
    afterNear: string[];
    afterFar: string[];
  } | null>(null);
  const [previewImages, setPreviewImages] = useState<{
    images: string[];
    currentIndex: number;
  } | null>(null);

  // Documents Tab state
  const [isDragging, setIsDragging] = useState(false);
  const [selectedDocFile, setSelectedDocFile] = useState<File | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [documentFiles, setDocumentFiles] = useState<FileWithPreview[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);

// DURING images preview (max 10)
  const [duringUploadFiles, setDuringUploadFiles] = useState<File[]>([]);
  const [isPreparingPreview, setIsPreparingPreview] = useState(false);

  // Upload progress and result modals
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [showUploadProgressModal, setShowUploadProgressModal] = useState(false);
  const [showUploadResultModal, setShowUploadResultModal] = useState(false);
  // remembers the *next* index to use for each (specId, category) pair
  const nextIndexRef = React.useRef<Record<string, Record<string, number>>>({});
  // 🚀 MEMOIZED OPERATIONS
const memoizedSortSorCodes = useMemo(() => {
  return (sorCodes: SORCode[]) => sortSorCodesKeepIndex(sorCodes);
}, []);

const memoizedLocationData = useMemo(() => {
  if (!jobDetails) return [];
  return jobDetails.locations.map((location, locationIndex) => {
    const total = location.sorCodes.length;
    const completed = location.sorCodes.filter((s) => s.isComplete).length;
    const displayCount = total > 0 ? `${completed}/${total}` : '0/0';
    const sortedWithIdx = memoizedSortSorCodes(location.sorCodes);
    return { location, locationIndex, total, completed, displayCount, sortedWithIdx };
  });
}, [jobDetails, memoizedSortSorCodes]);

// 🚀 PRELOAD CRITICAL RESOURCES
useEffect(() => {
  // Preload image compression worker
  if (typeof Worker !== 'undefined') {
    try {
      // Pre-initialize compression to warm up web workers
const dummyFile = new File([''], 'dummy.jpg', { type: 'image/jpeg' });
imageCompression(dummyFile, { maxSizeMB: 0.1, useWebWorker: true }).catch(() => {
  // Ignore errors, this is just for preloading
});
    } catch (error) {
      console.log('Web worker preload failed:', error);
    }
  }
}, []);

  
  // ----------------------------- Data Fetching -----------------------------
  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);

// 🚀 PARALLEL QUERIES - Execute all independent queries simultaneously
const [liveboardResult, userResult] = await Promise.all([
  supabase
    .from('liveboard')
    .select(`
      id,
      job_id,
      jobs (
        job_number,
        address,
        type,
        additional_info,
        op_notebook,
        start_date,
        surveyor,
        keysafe_code,
        endjobstatus
      )
    `)
    .eq('job_id', jobId)
    .single(),
  supabase.auth.getUser()
]);

const { data: liveboardData, error: liveboardError } = liveboardResult;
const { data: { user }, error: userErr } = userResult;

if (liveboardError || userErr || !user) {
  console.error('Failed to fetch initial data:', { liveboardError, userErr });
  setIsLoading(false);
  return;
}

// derive year/month
const jobStartDate = liveboardData.jobs.start_date;
const jobYear = jobStartDate
  ? new Date(jobStartDate).getFullYear().toString()
  : 'unknown';
const jobMonth = jobStartDate
  ? ('0' + (new Date(jobStartDate).getMonth() + 1)).slice(-2)
  : 'unknown';
const jobType = liveboardData.jobs.type;


// Get user team_id
const { data: userRow, error: rowErr } = await supabase
  .from('users')
  .select('team_id')
  .eq('id', user.id)
  .single();
      if (rowErr || !userRow?.team_id) {
        console.error('User has no team:', rowErr);
        setIsLoading(false);
        return;
      }
      const teamId = userRow.team_id;

      // 3️⃣ Fetch only this team’s assignments for this job
      const { data: assignments, error: assignErr } = await supabase
        .from('sor_code_assignments')
        .select('spec_id')
        .eq('job_id', jobId)
        .eq('team_id', teamId);
      if (assignErr) {
        console.error('Error fetching assignments:', assignErr);
        setIsLoading(false);
        return;
      }
      const specIds = assignments
        .map((a: any) => a.spec_id)
        .filter(Boolean) as string[];

      // 4️⃣ Fetch the specification details (including code_number)
      const { data: specRows, error: specErr } = await supabase
        .from('specification')
        .select(`
            id,
            code_number,
            sor_code,
            description,
            location,
            quantity,
            unit,
            notes,
            liet_aprasymas,
            op_note,
            before_pics,
            after_near_pics,
            after_far_pics
          `)
        .in('id', specIds);
      if (specErr) {
        console.error('Error fetching specification rows:', specErr);
        setIsLoading(false);
        return;
      }

// 🚀 SKIP STORAGE CHECKS ON INITIAL LOAD - Use DB flags only for speed
// Storage checks will happen on-demand when viewing images
const imageMap = new Map(); // Empty map, will use DB flags only


// 5️⃣ Build SORCode objects and group by location
const grouped: Record<string, SORCode[]> = {};
for (const row of specRows || []) {
  const specId = row.id;
  
  const beforeExists = Boolean(row.before_pics);
  const afterNearExists = Boolean(row.after_near_pics);
  const afterFarExists = Boolean(row.after_far_pics);
  const duringExists = false; // Will be checked on-demand when viewing


        
        // only consider a code “complete” once both AFTER‐Near and AFTER‐Far are uploaded
        const isComplete = afterNearExists && afterFarExists;


        const sorObj: SORCode = {
          codeNumber: row.code_number ?? 0,      // ★ code_number injected
          code: row.sor_code,
          specificationId: specId,
          description: row.description || '',
          location: row.location || '',
          quantity: row.quantity || '',
          unit: row.unit || '',
          surveyornotes: row.notes || '',
          liet_aprasymas: row.liet_aprasymas || '',
          op_note: row.op_note || '',
          images: {
            before: beforeExists,
            during: duringExists,
            afterNear: afterNearExists,
            afterFar: afterFarExists,
          },
          isComplete,
        };
        if (!grouped[sorObj.location]) grouped[sorObj.location] = [];
        grouped[sorObj.location].push(sorObj);
      }

      // 6️⃣ Assemble final JobDetails
      const jobDetailsObj: JobDetails = {
        jobNumber: liveboardData.jobs.job_number,
        address: liveboardData.jobs.address,
        keysafeCode: liveboardData.jobs.keysafe_code || 'N/A',
        surveyor: liveboardData.jobs.surveyor,
        type: jobType,
        additionalInfo: liveboardData.jobs.additional_info,
        op_notebook: liveboardData.jobs.op_notebook || '',
        startDate: liveboardData.jobs.start_date,
        jobYear,
        jobMonth,
        endStatus: (liveboardData.jobs.endjobstatus as CleaningStatus) || 'Not Started',
        locations: Object.entries(grouped).map(([name, sorCodes]) => ({
          name,
          sorCodes,
        })),
      };

      setJobDetails(jobDetailsObj);
      setJobNotesDraft(jobDetailsObj.op_notebook);
      setIsLoading(false);
    };

    fetchData();
  }, [jobId]);

  // ----------------------------- refreshSORState Helper -----------------------------
  const refreshSORState = async (specificationId: string) => {
    if (!jobDetails || !jobId) return;
    try {
    
    // 🚀 SINGLE BATCH CALL instead of 4 sequential calls
    const imageStatus = await checkAllImagesForSpec(specificationId, jobDetails, jobId);
    const isComplete = imageStatus.afterNear && imageStatus.afterFar;
  
    setJobDetails((jd) => {
      if (!jd) return jd;
      return {
        ...jd,
        locations: jd.locations.map((loc) => ({
          ...loc,
          sorCodes: loc.sorCodes.map((s) =>
            s.specificationId === specificationId
              ? { ...s, images: imageStatus, isComplete }
              : s
          ),
        })),
      };
    });
  } catch (error) {
    console.error('Error refreshing SOR state:', error);
  }
  };
  

  // ----------------------------- processAndUploadImage -----------------------------
  const processAndUploadImage = async (
    file: File,
    currentModal: {
      locationIndex: number;
      sorIndex: number;
      type: 'before' | 'during' | 'afterNear' | 'afterFar';
      isOpen: boolean;
    },
    jobDetails: JobDetails,
    jobId: string
  ) => {
    try {
      // 🚀 ASYNC COMPRESSION - Don't block UI thread
      const compressed = await new Promise<File>((resolve, reject) => {
        // Use setTimeout to yield to event loop
        setTimeout(async () => {
          try {
            const result = await imageCompression(file, {
              ...compressionOptions,
              useWebWorker: true, // Ensure web worker usage
            });
            resolve(result);
          } catch (error) {
            reject(error);
          }
        }, 0);
      });  
      const ext = compressed.name.split('.').pop() ?? 'jpg';
      const { locationIndex, sorIndex, type } = currentModal;
      const sor = jobDetails.locations[locationIndex].sorCodes[sorIndex];
      const specId = sor.specificationId;
      

// 🚀 SEQUENTIAL NAMING via nextIndexRef to avoid duplicates/gaps
const dir = `${jobDetails.jobYear}/${jobDetails.jobMonth}/${jobDetails.type}/${jobId}/specification/${specId}/${type}`;
// Initialize counter if needed
if (!nextIndexRef.current[specId]) nextIndexRef.current[specId] = {};
if (nextIndexRef.current[specId][type] == null) {
  // first time: scan existing files to find the first missing index
  const { data: list } = await supabase.storage
    .from('job-images')
    .list(dir, { limit: 200 });
  const nums = (list || [])
    .map(f => {
      const m = f.name.match(new RegExp(`^${type}-(\\d+)\\.`));
      return m ? parseInt(m[1], 10) : null;
    })
    .filter((n): n is number => n !== null)
    .sort((a, b) => a - b);
  let init = 1;
  for (const n of nums) {
    if (n === init) init++;
    else if (n > init) break;
  }
  nextIndexRef.current[specId][type] = init;
}
// grab-and-increment for this upload
const nextNum = nextIndexRef.current[specId][type]++;
const fileName = `${type}-${nextNum}.${ext}`;

const uploadPath =
  `${jobDetails.jobYear}/${jobDetails.jobMonth}/${jobDetails.type}` +
  `/${jobId}/specification/${specId}/${type}/${fileName}`;


// 🚀 RETRY UPLOAD WITH EXPONENTIAL BACKOFF
let uploadErr;
let retryCount = 0;
const maxRetries = 3;

while (retryCount <= maxRetries) {
  const { error } = await supabase.storage
    .from('job-images')
    .upload(uploadPath, compressed, { cacheControl: '3600', upsert: false });

  if (!error) {
    uploadErr = null;
    break;
  }

  uploadErr = error;

// If duplicate error, grab next sequential number and retry
if (error.message?.includes('already exists') && retryCount < maxRetries) {
  const newNum = nextIndexRef.current[specId][type]++;
  const newFileName = `${type}-${newNum}.${ext}`;
  const newUploadPath = `${jobDetails.jobYear}/${jobDetails.jobMonth}/${jobDetails.type}/${jobId}/specification/${specId}/${type}/${newFileName}`;

  retryCount++;
  await new Promise(resolve => setTimeout(resolve, 100 * retryCount)); // Exponential backoff

  const { error: retryError } = await supabase.storage
    .from('job-images')
    .upload(newUploadPath, compressed, { cacheControl: '3600', upsert: false });

  if (!retryError) {
    uploadErr = null;
    break;
  }
  uploadErr = retryError;
} else {
  break;
}
}


      // update spec flags in database
      const payload: any = {};
      if (type === 'before') payload.before_pics = true;
      if (type === 'afterNear') payload.after_near_pics = true;
      if (type === 'afterFar') payload.after_far_pics = true;

      const { error: updErr } = await supabase
        .from('specification')
        .update(payload)
        .eq('id', specId);
      if (updErr) throw updErr;

      // if both after_near + after_far now true, set after_pics
      if (type === 'afterNear' || type === 'afterFar') {
        const { data: srow, error: serr } = await supabase
          .from('specification')
          .select('after_near_pics, after_far_pics')
          .eq('id', specId)
          .single();
        if (!serr && srow.after_near_pics && srow.after_far_pics) {
          await supabase
            .from('specification')
            .update({ after_pics: true })
            .eq('id', specId);
        }
      }

      // Update local state directly instead of using refreshSORState
setJobDetails((jd) => {
  if (!jd) return jd;
  return {
    ...jd,
    locations: jd.locations.map((loc) => ({
      ...loc,
      sorCodes: loc.sorCodes.map((s) => {
        if (s.specificationId === specId) {
          const updatedImages = { ...s.images };
          if (type === 'before') updatedImages.before = true;
          if (type === 'afterNear') updatedImages.afterNear = true;
          if (type === 'afterFar') updatedImages.afterFar = true;
          const isComplete = updatedImages.afterNear && updatedImages.afterFar;
          return { ...s, images: updatedImages, isComplete };
        }
        return s;
      }),
    })),
  };
});

    } catch (err) {
      console.error("Compression/upload error:", err);
      throw err;
    }
  };

  // ----------------------------- Handlers -----------------------------
const handleDuringUploadConfirm = async (files: File[]) => {
    if (!uploadModal || !jobDetails) return;
    
    try {
    setUploadProgress({ current: 0, total: files.length, failed: [] });
    setShowUploadProgressModal(true);
  
const MAX_CONCURRENCY = 2; // 🚀 REDUCED CONCURRENCY to prevent conflicts
    const BATCH_SIZE = 2; // 🚀 CRITICAL: Reduced from 4 to 2 for iOS 18 compatibility

// 🚀 BATCH COMPRESSION - Process in chunks to prevent memory issues
const compressedFiles: { file: File; originalIndex: number }[] = [];
try {
  for (let i = 0; i < files.length; i += BATCH_SIZE) {
    const batch = files.slice(i, i + BATCH_SIZE);
    
    // Add 800ms delay between batches to prevent memory pressure on mobile
if (i > 0) {
      // 🚀 iOS 18 FIX: Aggressive memory cleanup between batches
      await new Promise(resolve => setTimeout(resolve, 1200)); // Increased from 800ms
      
      // Force garbage collection hint for Safari
      if (window.performance && window.performance.memory) {
        // @ts-ignore
        const usedMemory = window.performance.memory.usedJSHeapSize / 1048576; // MB
        console.log(`Memory usage: ${usedMemory.toFixed(2)}MB`);
      }
    }
    
    const compressionPromises = batch.map(async (file, batchIndex) => {
      try {
        const compressed = await imageCompression(file, {
          maxSizeMB: 0.5, // 🚀 Reduced from 0.8 for mobile stability
          maxWidthOrHeight: 1920,
          useWebWorker: true,
        });
        return { file: compressed, originalIndex: i + batchIndex };
      } catch (error) {
        console.error(`Compression failed for file ${i + batchIndex}:`, error);
        // Return original file if compression fails
        return { file, originalIndex: i + batchIndex };
      }
    });
    
    const batchResults = await Promise.all(compressionPromises);
    compressedFiles.push(...batchResults);
    
    // Update progress during compression phase
    setUploadProgress(prev => prev ? { 
      ...prev, 
      current: Math.floor((i + BATCH_SIZE) / 2) // Show compression progress
    } : null);
  }
} catch (error) {
    console.error('Batch compression error:', error);
    toast.error('Memory limit reached. iOS 18 users: Please upload 5-10 images at a time.');
  setShowUploadProgressModal(false);
  return;
}

  
    // 🚀 BATCH UPLOAD - Upload compressed files with higher concurrency
    let idx = 0;
    const pool: Promise<void>[] = [];
  
    const enqueue = () => {
      while (idx < compressedFiles.length && pool.length < MAX_CONCURRENCY) {
        const { file } = compressedFiles[idx++];
        // 🚀 ENHANCED RETRY LOGIC with staggered delays
const uploadWithRetry = async (fileIndex: number): Promise<void> => {
  // Stagger initial delays to prevent simultaneous uploads
  await new Promise(resolve => setTimeout(resolve, fileIndex * 150)); // 🚀 Increased to 150ms
  
  try {
    await processAndUploadImage(file, uploadModal, jobDetails!, jobId!);
  } catch (error) {
    console.error(`Upload failed for file ${fileIndex}:`, error?.message || 'Unknown error');
    throw error;
  }
};

        
const currentIdx = idx - 1; // Store current index before increment
const p = uploadWithRetry(currentIdx)
        .catch(err => {
          setUploadProgress(prev =>
            prev ? { ...prev, failed: [...prev.failed, { file, error: err?.message || 'Upload failed' }] } : null
          );
        })
        .finally(() =>
          setUploadProgress(prev => prev ? { ...prev, current: prev.current + 1 } : null)
        )
        .finally(() => {
          pool.splice(pool.indexOf(p), 1);
          enqueue();
        });
        
  
        pool.push(p);
      }
    };
    enqueue();
    await Promise.all(pool);     // wait for all outstanding uploads
  
setShowUploadProgressModal(false);
    setShowUploadResultModal(true);
    setDuringUploadFiles([]);
    setUploadModal(null);
  } catch (error) {
    console.error('Critical upload error:', error);
    toast.error('Upload process crashed. Please try again with 10 images or fewer.');
    setShowUploadProgressModal(false);
    setUploadProgress(null);
    setDuringUploadFiles([]);
  }
};
  

  const handleImageUpload = async (file: File) => {
    if (!uploadModal || !jobDetails) return;
    const toastId = toast.loading('Uploading image...');
    try {
      await processAndUploadImage(file, uploadModal, jobDetails, jobId!);
      toast.success('Image uploaded successfully!', { id: toastId });
    } catch {
      toast.error('Image upload failed', { id: toastId });
    }
  };

  const handleRemoveCode = async (reason: string) => {
    if (!showRemoveCodeModal || !jobDetails) return;
    const { locationIndex, sorIndex } = showRemoveCodeModal;
    const sor = jobDetails.locations[locationIndex].sorCodes[sorIndex];
    const specId = sor.specificationId;
  
    // 1️⃣ Persist removal in Supabase
    const { error } = await supabase
      .from('specification')
      .update({
        op_note: reason,
        code_omitted: 'O',
        quantity: 0,
        total: 0,
        rate: 0,
        discount: 0,
        before_pics: true,
        after_near_pics: true,
        after_far_pics: true,
        after_pics: true,
        removed_pics: true,
      })
      .eq('id', specId);
  
    if (error) {
      console.error('Failed to remove code:', error);
      toast.error('Failed to remove SOR code');
      return;
    }
  
    // 2️⃣ Update local state
    setJobDetails((jd) => {
      if (!jd) return jd;
      const updated = { ...jd };
      const target = updated.locations[locationIndex].sorCodes[sorIndex];
      target.quantity = '0';
      target.op_note = reason;
      target.images = {
        before: true,
        during: target.images.during,      // keep existing DURING flag
        afterNear: true,
        afterFar: true,
      };
      target.isComplete = true;
      return updated;
    });
  
    setShowRemoveCodeModal(null);
    toast.success('SOR code removed.');
  };
  

  const addNoteToSpec = async (
    note: string,
    locationIndex: number,
    sorIndex: number
  ) => {
    if (!jobDetails) return;
    const specId =
      jobDetails.locations[locationIndex].sorCodes[sorIndex].specificationId;
    const { error } = await supabase
      .from('specification')
      .update({ op_note: note })
      .eq('id', specId);
    if (error) {
      console.error('Failed to update operative note:', error);
      toast.error('Failed to save operative note');
      return;
    }
    const newDetails = { ...jobDetails };
    newDetails.locations[locationIndex].sorCodes[sorIndex].op_note = note;
    setJobDetails(newDetails);
    setShowAddNoteModal(null);
    toast.success('Operative note added.');
  };

  const saveJobNotes = async () => {
    if (!jobDetails) return;
    const { error } = await supabase
      .from('jobs')
      .update({ op_notebook: jobNotesDraft })
      .eq('job_number', jobDetails.jobNumber);
    if (error) {
      toast.error('Something went wrong. Please try again.');
      return;
    }
    setJobDetails({ ...jobDetails, op_notebook: jobNotesDraft });
    setIsEditingJobNotes(false);
    toast.success('Job notes saved.');
  };

  const fetchImagesForSOR = async (
    specId: string,
    type: 'before' | 'during' | 'afterNear' | 'afterFar'
  ): Promise<string[]> => {
    if (!jobId || !jobDetails) return [];
    const { jobYear, jobMonth } = jobDetails;
    const path = `${jobYear}/${jobMonth}/${jobDetails.type}/${jobId}/specification/${specId}/${type}`;
    const { data, error } = await supabase.storage
      .from('job-images')
      .list(path, { limit: 100 });
    if (error || !data) {
      console.error(`Error listing ${type} images:`, error);
      return [];
    }
    const valid = data.filter(
      (f) => !f.name.startsWith('.') && /\.(jpe?g|png|gif|webp)$/i.test(f.name)
    );
    return valid
      .map((file) => {
        const { data: urlData } = supabase.storage
          .from('job-images')
          .getPublicUrl(`${path}/${file.name}`);
        return urlData?.publicUrl || '';
      })
      .filter(Boolean);
  };

  const loadViewImages = async (locationIndex: number, sorIndex: number) => {
    if (!jobDetails) return;
    const specId = jobDetails.locations[locationIndex].sorCodes[sorIndex].specificationId;
    const [before, afterNear, afterFar] = await Promise.all([
      fetchImagesForSOR(specId, 'before'),
      fetchImagesForSOR(specId, 'afterNear'),
      fetchImagesForSOR(specId, 'afterFar'),
    ]);
    const during = await fetchImagesForSOR(specId, 'during');
    setViewImages({ before, during, afterNear, afterFar });
  };

  const handleDragOverDocs = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleDragLeaveDocs = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };
  const handleDropDocs = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) {
      setSelectedDocFile(dropped);
      setShowUploadModal(true);
    }
  };
  const handleFileSelectDocs = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedDocFile(file);
      setShowUploadModal(true);
    }
  };
  const handleUploadDoc = async (file: File, customName: string) => {
    if (!jobDetails) return;
    const { jobYear, jobMonth } = jobDetails;
    const ext = file.name.split('.').pop() || '';
    const final = customName.endsWith(`.${ext}`) ? customName : `${customName}.${ext}`;
    let processed = file;
    if (file.type.startsWith('image/')) {
      try {
        processed = await imageCompression(file, compressionOptions);
      } catch {
        toast.error('Compression failed, uploading original file.');
      }
    }
    const path = `${jobYear}/${jobMonth}/${jobDetails.type}/${jobId}/files/${final}`;
    const tempId = Date.now().toString();
    const tempUrl = URL.createObjectURL(processed);
    setDocumentFiles((prev) => [
      ...prev,
      {
        id: tempId,
        name: final,
        customName: final,
        type: processed.type,
        size: processed.size,
        uploadedAt: new Date(),
        url: tempUrl,
        file: processed,
        isUploading: true,
      },
    ]);
    const { error: upErr } = await supabase.storage.from('job-images').upload(path, processed);
    if (upErr) throw upErr;
    const { data: urlData } = supabase.storage.from('job-images').getPublicUrl(path);
    setDocumentFiles((prev) =>
      prev.map((doc) =>
        doc.id === tempId
          ? { ...doc, id: final, url: urlData?.publicUrl || '', isUploading: false }
          : doc
      )
    );
  };
  const handleDeleteDoc = async (fileToDelete: FileWithPreview) => {
    if (!jobDetails) return;
    const { jobYear, jobMonth } = jobDetails;
    try {
      const { error } = await supabase.storage
        .from('job-images')
        .remove([`${jobYear}/${jobMonth}/${jobDetails.type}/${jobId}/files/${fileToDelete.name}`]);
      if (error) throw error;
      setDocumentFiles((prev) => prev.filter((f) => f.id !== fileToDelete.id));
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  const toggleViewImages = (locationIndex: number, sorIndex: number) => {
    if (
      expandedViewImages &&
      expandedViewImages.locationIndex === locationIndex &&
      expandedViewImages.sorIndex === sorIndex
    ) {
      setExpandedViewImages(null);
      setViewImages(null);
    } else {
      setExpandedViewImages({ locationIndex, sorIndex });
      loadViewImages(locationIndex, sorIndex);
    }
  };

  const refreshViewImages = async () => {
    if (expandedViewImages) {
      await loadViewImages(
        expandedViewImages.locationIndex,
        expandedViewImages.sorIndex
      );
    }
  };

  const openPreview = (images: string[], index: number) =>
    setPreviewImages({ images, currentIndex: index });
  const closePreview = () => setPreviewImages(null);
  const prevImage = () =>
    setPreviewImages((prev) =>
      prev && prev.currentIndex > 0
        ? { ...prev, currentIndex: prev.currentIndex - 1 }
        : prev
    );
  const nextImage = () =>
    setPreviewImages((prev) =>
      prev && prev.currentIndex < prev.images.length - 1
        ? { ...prev, currentIndex: prev.currentIndex + 1 }
        : prev
    );

// 🔥 PERF PATCH – poll only incomplete codes every 30 s (or use Realtime)
useEffect(() => {
  if (!jobDetails) return;
  const idsToWatch = jobDetails.locations
    .flatMap((loc) => loc.sorCodes)
    .filter((s) => !s.isComplete)          // ⬅ only the ones still moving
    .map((s) => s.specificationId);

  if (idsToWatch.length === 0) return;

  const interval = setInterval(() => {
    // Check if component is still mounted before running
    if (document.contains(document.querySelector('.max-w-4xl'))) {
      idsToWatch.forEach(id => {
        try {
          refreshSORState(id);
        } catch (error) {
          console.error('Background refresh error:', error);
        }
      });
    }
  }, 30000);
  

  return () => clearInterval(interval);
}, [jobDetails]);


  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-black space-y-4">
        <LoadingSpinner size="lg" />
        <p className="text-white text-lg">Gathering Information...</p>
      </div>
    );
  }
  if (!jobDetails) return null;

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-6 bg-black text-white">
      {/* Header */}
      <div className="flex items-center space-x-4">
        <Button variant="ghost" onClick={() => navigate(-1)} leftIcon={<ArrowLeft size={20} />}>
          Go Back
        </Button>
        <h1 className="text-2xl font-bold">Job Specification</h1>
      </div>

      {/* Job Info */}
      <div className="bg-black border border-red-500 rounded-lg p-4 space-y-4">
        <h2 className="text-xl font-semibold text-red-500">Job Information</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-sm text-gray-300">Job Number</p>
            <p className="font-medium">{jobDetails.jobNumber}</p>
          </div>
          <div>
            <p className="text-sm text-gray-300">Address</p>
            <p className="font-medium">{jobDetails.address}</p>
          </div>
          <div>
            <p className="text-sm text-gray-300">Keysafe Code</p>
            <p className="font-medium">{jobDetails.keysafeCode}</p>
          </div>
          <div>
            <p className="text-sm text-gray-300">Surveyor</p>
            <p className="font-medium">{jobDetails.surveyor}</p>
          </div>
          <div>
            <p className="text-sm text-gray-300">Type</p>
            <p className="font-medium">{jobDetails.type}</p>
          </div>
          <div>
            <p className="text-sm text-gray-300">Additional Info</p>
            <p className="font-medium">{jobDetails.additionalInfo}</p>
          </div>
        </div>
      </div>

      {/* ───────────────── Ready to Clean ───────────────── */}
      {true && (
  <div className="flex justify-center">
    <Button
      variant="primary"
      disabled={sendingCleanStatus}
      onClick={async () => {
        if (!jobDetails) return;
        const missingCount = countMissingAfterPics(jobDetails.locations);
        const confirmMsg = missingCount
          ? `${missingCount} AFTER picture(s) missing.\nSend cleaners anyway?`
          : 'All AFTER pics present. Mark job "To Be Cleaned"?';
        if (!window.confirm(confirmMsg)) return;

        setSendingCleanStatus(true);
        const newStatus: CleaningStatus =
        missingCount ? 'To Be Cleaned (B/W)' : 'To Be Cleaned';
        const { error } = await supabase
          .from('jobs')
          .update({ endjobstatus: newStatus })
          .eq('id', jobId);
        setSendingCleanStatus(false);

        if (error) toast.error('Could not update status');
        else {
          toast.success(`Job marked "${newStatus}"`);
          setJobDetails({ ...jobDetails, endStatus: newStatus });
        }
      }}
    >
      Ready to Clean
    </Button>
  </div>
)}


      {/* SOR Codes */}
      <div className="space-y-4">
        <h2 className="text-xl font-semibold text-red-500">SOR Codes</h2>
        {jobDetails.locations.length === 0 ? (
          <div className="p-4 text-gray-300 border border-red-500 rounded">
            No SOR codes assigned for this job.
          </div>
        ) : (
          memoizedLocationData.map(({ location, locationIndex, total, completed, displayCount, sortedWithIdx }) => {
            return (
              <div key={location.name} className="bg-black border border-red-500 rounded-lg mb-2">
                <button
                  className="w-full p-4 flex items-center justify-between bg-black hover:bg-gray-800 transition-colors"
                  onClick={() =>
                    setExpandedLocations((prev) =>
                      prev.includes(location.name)
                        ? prev.filter((n) => n !== location.name)
                        : [...prev, location.name]
                    )
                  }
                >
                  <span className="font-medium">
                    {location.name}
                    <span className="ml-2 text-sm text-gray-300">{displayCount}</span>
                  </span>
                  <ChevronDown
                    className={`transform transition-transform ${
                      expandedLocations.includes(location.name) ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence>
                  {expandedLocations.includes(location.name) && (
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: 'auto' }}
                      exit={{ height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden bg-black"
                    >
                      <div className="p-4 space-y-4 border-t border-red-500">
                        {sortedWithIdx.map(({ sor, originalIndex }) => (
                          <div
                            key={sor.code + originalIndex}
                            className={`p-4 rounded ${
                              sor.isComplete
                                ? 'bg-green-700 border border-green-500'
                                : 'bg-black border border-red-500'
                            }`}
                          >
                            {/* ★ CODE_NUMBER CIRCLE + SOR CODE */}
                            <div className="flex items-center mb-1 space-x-2">
                              <div className="w-6 h-6 rounded-full bg-red-500 text-white flex items-center justify-center text-sm font-semibold">
                                {sor.codeNumber}
                              </div>
                              <h3 className="font-bold text-red-500">{sor.code}</h3>
                            </div>

                            <p className="text-sm text-white">
                              {sor.quantity} {sor.unit}
                            </p>
                            {sor.surveyornotes && (
                              <p className="text-sm mt-1">
                                <span className="font-bold text-red-500">Surveyor Notes:</span>{' '}
                                <span className="text-white">{sor.surveyornotes}</span>
                              </p>
                            )}
                            <p className="text-sm mt-1">
                              <span className="font-bold text-red-500">Description:</span>{' '}
                              <span className="text-white">{sor.description}</span>
                            </p>
                            <p className="text-sm mt-1">
                              <span className="font-bold text-red-500">Explanation:</span>{' '}
                              <span className="text-white">{sor.liet_aprasymas}</span>
                            </p>
                            {sor.op_note && (
                              <p className="text-sm text-yellow-300 mt-1">
                                Operative Note: {sor.op_note}
                              </p>
                            )}
                            <div className="grid grid-cols-2 grid-rows-3 gap-2 mt-4">
                              <Button
                                variant={sor.images.before ? 'success' : 'danger'}
                                size="sm"
                                leftIcon={<Upload size={16} />}
                                onClick={() =>
                                  setUploadModal({
                                    isOpen: true,
                                    type: 'before',
                                    locationIndex,
                                    sorIndex: originalIndex,
                                  })
                                }
                              >
                                BEFORE
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<Upload size={16} />}
                                disabled={!sor.images.before}
                                onClick={() =>
                                  setUploadModal({
                                    isOpen: true,
                                    type: 'during',
                                    locationIndex,
                                    sorIndex: originalIndex,
                                  })
                                }
                              >
                                DURING
                              </Button>
                              <Button
                                variant={sor.images.afterNear ? 'success' : 'danger'}
                                size="sm"
                                leftIcon={<Upload size={16} />}
                                disabled={!sor.images.before}
                                onClick={() =>
                                  setUploadModal({
                                    isOpen: true,
                                    type: 'afterNear',
                                    locationIndex,
                                    sorIndex: originalIndex,
                                  })
                                }
                              >
                                MID-PROCESS
                              </Button>
                              <Button
                                variant={sor.images.afterFar ? 'success' : 'danger'}
                                size="sm"
                                leftIcon={<Upload size={16} />}
                                disabled={!sor.images.before}
                                onClick={() =>
                                  setUploadModal({
                                    isOpen: true,
                                    type: 'afterFar',
                                    locationIndex,
                                    sorIndex: originalIndex,
                                  })
                                }
                              >
                                AFTER
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<FileText size={16} />}
                                onClick={() =>
                                  setShowAddNoteModal({
                                    isOpen: true,
                                    locationIndex,
                                    sorIndex: originalIndex,
                                  })
                                }
                              >
                                Add Note
                              </Button>
                              <Button
                                variant="warning"
                                size="sm"
                                leftIcon={<Trash2 size={16} />}
                                onClick={() =>
                                  setShowRemoveCodeModal({
                                    isOpen: true,
                                    locationIndex,
                                    sorIndex: originalIndex,
                                    code: sor.code,
                                  })
                                }
                              >
                                Remove
                              </Button>
                            </div>
                            <div className="mt-2">
                              <Button
                                variant="info"
                                size="sm"
                                leftIcon={<Eye size={16} />}
                                onClick={() =>
                                  toggleViewImages(locationIndex, originalIndex)
                                }
                              >
                                View Images
                              </Button>
                            </div>
                            {expandedViewImages &&
                              expandedViewImages.locationIndex === locationIndex &&
                              expandedViewImages.sorIndex === originalIndex &&
                              viewImages && (
                                <div className="mt-2 border-t border-gray-600 pt-2">
                                  <div className="flex justify-end mb-2">
                                    <Button variant="ghost" size="xs" onClick={refreshViewImages}>
                                      Refresh
                                    </Button>
                                  </div>
                                  {(['before', 'afterNear', 'afterFar'] as const).map((cat) => (
                                    <div key={cat} className="mb-2">
<h4 className="text-sm text-red-500 mb-1 uppercase">
  {cat === 'afterNear'
    ? 'Mid-Process'
    : cat === 'afterFar'
    ? 'After'
    : cat}
</h4>
                                      <div className="flex flex-wrap gap-2">
                                        {viewImages[cat].length > 0 ? (
                                          viewImages[cat].map((url, idx) => (
                                            <div
                                              key={idx}
                                              className="w-16 h-16 border border-gray-500 flex items-center justify-center cursor-pointer"
                                              onClick={() => openPreview(viewImages[cat], idx)}
                                            >
                                              <img
                                                src={url}
                                                alt={`${cat} ${idx + 1}`}
                                                className="object-cover w-full h-full"
                                              />
                                            </div>
                                          ))
                                        ) : (
                                          <span className="text-xs">No images uploaded</span>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })
        )}
      </div>

      {/* Operative Notebook Section */}
      <div className="bg-black border border-red-500 rounded-lg p-4 space-y-4">
        <h2 className="text-xl font-semibold text-red-500">Operative Notebook</h2>
        {isEditingJobNotes ? (
          <>
            <textarea
              className="w-full p-2 bg-gray-800 text-white rounded border border-red-500"
              rows={3}
              value={jobNotesDraft}
              onChange={(e) => setJobNotesDraft(e.target.value)}
              placeholder="Enter main job notes..."
            />
            <div className="flex justify-end gap-2">
              <Button onClick={saveJobNotes}>Confirm</Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setJobNotesDraft(jobDetails.op_notebook);
                  setIsEditingJobNotes(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between">
            <div className="text-yellow-300 whitespace-pre-line">{jobDetails.op_notebook}</div>
            <button
              onClick={() => setIsEditingJobNotes(true)}
              title="Edit Job Notes"
              className="ml-2"
            >
              ✏️
            </button>
          </div>
        )}
      </div>

      {/* Image Upload Modal for non-DURING */}
      {uploadModal && uploadModal.type !== 'during' && (
        <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-60 z-50 p-4 overflow-y-auto">
          <div className="bg-black border border-red-500 p-4 rounded-md w-11/12 max-w-md">
            <h2 className="text-xl text-red-500 mb-4">
  Upload {uploadModal.type === 'afterNear' ? 'Mid-Process' : uploadModal.type === 'afterFar' ? 'After' : uploadModal.type} Image
</h2>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                if (e.target.files) {
                  handleImageUpload(e.target.files[0]);
                  setUploadModal(null);
                }
              }}
            />
            <div className="flex justify-end mt-4 gap-2">
              <Button variant="ghost" onClick={() => setUploadModal(null)}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* DURING Upload Modal */}
      {uploadModal && uploadModal.type === 'during' && (
        <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-60 z-50 p-4 overflow-y-auto">
          <div className="bg-black border border-red-500 p-4 rounded-md w-11/12 max-w-md">
{duringUploadFiles.length === 0 ? (
              <>
                <h2 className="text-xl text-red-500 mb-4">Select up to 10 DURING Images </h2>
                {isPreparingPreview && (
                  <div className="flex items-center justify-center py-4">
                    <LoadingSpinner size="sm" />
                    <span className="ml-2 text-white">Preparing preview...</span>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/*"
                  multiple
onChange={(e) => {
                    if (e.target.files) {
                      // 🚀 iOS 18 FIX: Reduced limit from 20 to 10
                      const filesArray = Array.from(e.target.files).slice(0, 10);
                      
                      // 🚀 INSTANT PREVIEW: Show loading and prepare files
                      setIsPreparingPreview(true);
                      
                      // Use requestAnimationFrame for smooth transition
                      requestAnimationFrame(() => {
                        setDuringUploadFiles(filesArray);
                        setIsPreparingPreview(false);
                      });
                    }
                  }}
                />
                <div className="flex justify-end mt-4 gap-2">
                  <Button variant="ghost" onClick={() => setUploadModal(null)}>
                    Cancel
                  </Button>
                </div>
              </>
            ) : (
              <DuringUploadModal
                isOpen={true}
                files={duringUploadFiles}
                onRemove={(index) => setDuringUploadFiles((prev) => prev.filter((_, i) => i !== index))}
                onConfirm={handleDuringUploadConfirm}
                onCancel={() => {
                  setDuringUploadFiles([]);
                  setUploadModal(null);
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* Upload Progress Modal */}
      {showUploadProgressModal && uploadProgress && (
        <UploadProgressModal current={uploadProgress.current} total={uploadProgress.total} />
      )}

      {/* Upload Result Modal */}
      {showUploadResultModal && uploadProgress && (
        <UploadResultModal
          successCount={uploadProgress.total - uploadProgress.failed.length}
          failed={uploadProgress.failed}
          onClose={() => setShowUploadResultModal(false)}
          onRetry={(failedFiles) => {
            handleDuringUploadConfirm(failedFiles);
            setShowUploadResultModal(false);
          }}
        />
      )}

      {/* Add Note Modal */}
      {showAddNoteModal && (
        <AddNoteModal
          currentNote={jobDetails.locations[showAddNoteModal.locationIndex].sorCodes[showAddNoteModal.sorIndex].op_note}
          onConfirm={(note) => addNoteToSpec(note, showAddNoteModal.locationIndex, showAddNoteModal.sorIndex)}
          onCancel={() => setShowAddNoteModal(null)}
        />
      )}

      {/* Remove Code Modal */}
      {showRemoveCodeModal && (
        <RemoveCodeModalCustom
          onConfirm={(reason, file) => {
            (async () => {
              const fileExt = file.name.split('.').pop();
              const specId = jobDetails.locations[showRemoveCodeModal.locationIndex].sorCodes[showRemoveCodeModal.sorIndex].specificationId;
              // upload SAME file into before, afterNear, and afterFar
              for (const cat of ['before', 'afterNear', 'afterFar'] as const) {
                const dir = `${jobDetails.jobYear}/${jobDetails.jobMonth}/${jobDetails.type}/${jobId}/specification/${specId}/${cat}`;
                const { data: existingFiles } = await supabase.storage
                  .from('job-images')
                  .list(dir, { limit: 100 });
                const existingIndexes = (existingFiles || [])
                  .map(f => {
                    const m = f.name.match(new RegExp(`^${cat}-(\\d+)\\.`));
                    return m ? parseInt(m[1], 10) : 0;
                  })
                  .filter(n => n > 0);
                const nextIndex = existingIndexes.length > 0 ? Math.max(...existingIndexes) + 1 : 1;
                const filePath = `${dir}/${cat}-${nextIndex}.${fileExt}`;
                const { error } = await supabase.storage
                  .from('job-images')
                  .upload(filePath, file, { cacheControl: '3600', upsert: false });
                if (error) {
                  console.error(`Upload to ${cat} failed:`, error.message);
                  toast.error(`Failed to upload ${cat} image.`);
                  return;
                }
              }
              // finally mark the code removed/completed
              await handleRemoveCode(reason);
            })();
          }}
          onCancel={() => setShowRemoveCodeModal(null)}
        />
      )}

      {/* Preview Modal for "View Images" */}
      {previewImages && (
        <ImagePreviewModal
          images={previewImages.images}
          currentIndex={previewImages.currentIndex}
          onClose={closePreview}
          onPrev={prevImage}
          onNext={nextImage}
        />
      )}

      {/* Upload Modal for Documents */}
      <UploadModal
        isOpen={showUploadModal}
        onClose={() => {
          setShowUploadModal(false);
          setSelectedDocFile(null);
        }}
        onUpload={handleUploadDoc}
        selectedFile={selectedDocFile}
      />
    </div>
  );
}

export default JobSpecification;

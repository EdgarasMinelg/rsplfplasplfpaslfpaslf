import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface SplashScreenProps {
  onComplete: () => void;
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const [isVideoEnded, setIsVideoEnded] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const timeoutRef = useRef<NodeJS.Timeout>();

  useEffect(() => {
    const playVideo = async () => {
      if (videoRef.current) {
        try {
          await videoRef.current.play();
        } catch (error) {
          console.log('Video autoplay prevented:', error);
        }
      }
    };

    playVideo();

    // Set a fallback timeout in case video doesn't load or play
    timeoutRef.current = setTimeout(() => {
      setIsVideoEnded(true);
      onComplete();
    }, 3500);

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [onComplete]);

  const handleVideoEnd = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    setIsVideoEnded(true);
    onComplete();
  };

  return (
    <AnimatePresence>
      {!isVideoEnded && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black min-h-screen flex items-center justify-center z-50"
        >
          <video
            ref={videoRef}
            className="w-full h-full object-contain"
            autoPlay
            muted
            playsInline
            preload="auto"
            onEnded={handleVideoEnd}
            onCanPlay={() => {
              if (videoRef.current) {
                videoRef.current.play().catch(err => console.log('Play failed:', err));
              }
            }}
          >
            <source src="/videos/rsc-intro.webm" type="video/webm" />
            <source src="/videos/rsc-intro.mp4" type="video/mp4" />
            {/* Fallback to static image if video fails */}
            <img 
              src="/src/assets/images/rscapp.png" 
              alt="RSC App"
              className="w-full h-full object-contain"
            />
          </video>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
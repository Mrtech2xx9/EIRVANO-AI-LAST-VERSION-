import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useCloudFileUrl } from '../lib/cloudFileStorage';
import { extractDriveEmbedUrl } from '../lib/googleDriveService';
import { upsertStudentProgress } from '../lib/firestoreService';
import { Material } from '../types';
import { CloudMediaImg } from './CloudMediaImg';

function extractYouTubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '').trim();
      return id ? `https://www.youtube.com/embed/${id}?rel=0` : null;
    }
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}?rel=0`;
      if (u.pathname.startsWith('/embed/')) return url;
    }
  } catch {
    return null;
  }
  return null;
}

export function VideoLearningView() {
  const {
    user,
    selectedCurriculum,
    setSelectedCurriculum,
    selectedClass,
    setSelectedClass,
    selectedSubjectId,
    setSelectedSubjectId,
    selectedChapterId,
    setSelectedChapterId,
    subjects,
    chapters,
    materials,
    studentProgress,
    activeVideoMaterial,
    setActiveVideoMaterial,
    signInWithGoogle,
  } = useApp();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const publishedVideos = useMemo(
    () => materials.filter((m) => m.status === 'published' && m.materialType === 'video'),
    [materials]
  );

  const classSubjects = useMemo(
    () => subjects.filter((s) => s.curriculumId === selectedCurriculum && s.classNumber === selectedClass),
    [subjects, selectedCurriculum, selectedClass]
  );

  const subjectChapters = useMemo(
    () => chapters.filter((c) => c.subjectId === selectedSubjectId),
    [chapters, selectedSubjectId]
  );

  const chapterPlaylist = useMemo(() => {
    const exact = publishedVideos.filter(
      (v) =>
        v.curriculumId === selectedCurriculum &&
        v.classNumber === selectedClass &&
        (!selectedSubjectId || v.subjectId === selectedSubjectId) &&
        (!selectedChapterId || v.chapterId === selectedChapterId)
    );
    return exact.length > 0
      ? exact
      : publishedVideos.filter(
          (v) => v.curriculumId === selectedCurriculum && v.classNumber === selectedClass
        );
  }, [publishedVideos, selectedCurriculum, selectedClass, selectedSubjectId, selectedChapterId]);

  const currentVideo: Material | null = useMemo(() => {
    if (activeVideoMaterial && publishedVideos.some((v) => v.id === activeVideoMaterial.id)) {
      return activeVideoMaterial;
    }
    return chapterPlaylist[0] || publishedVideos[0] || null;
  }, [activeVideoMaterial, chapterPlaylist, publishedVideos]);

  const progressMap = useMemo(
    () => new Map(studentProgress.map((p) => [p.materialId, p])),
    [studentProgress]
  );

  const currentProgress = currentVideo ? progressMap.get(currentVideo.id) : undefined;

  const relatedVideos = useMemo(() => {
    if (!currentVideo) return [];
    return publishedVideos
      .filter(
        (v) =>
          v.id !== currentVideo.id &&
          (v.subjectId === currentVideo.subjectId || v.classNumber === currentVideo.classNumber)
      )
      .slice(0, 6);
  }, [publishedVideos, currentVideo]);

  const currentIdx = currentVideo ? chapterPlaylist.findIndex((v) => v.id === currentVideo.id) : -1;
  const prevVideo = currentIdx > 0 ? chapterPlaylist[currentIdx - 1] : null;
  const nextVideo = currentIdx >= 0 && currentIdx < chapterPlaylist.length - 1 ? chapterPlaylist[currentIdx + 1] : null;

  const youtubeEmbed = currentVideo ? extractYouTubeEmbedUrl(currentVideo.fileUrl) : null;
  const driveEmbed = currentVideo ? extractDriveEmbedUrl(currentVideo.fileUrl) : null;
  const embedVideoUrl = youtubeEmbed || driveEmbed;

  const {
    url: resolvedVideoUrl,
    loading: loadingCloudVideo,
    error: cloudVideoError,
  } = useCloudFileUrl(embedVideoUrl ? null : currentVideo?.fileUrl);
  const { url: resolvedPosterUrl } = useCloudFileUrl(currentVideo?.thumbnailUrl);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [currentVideo?.id]);

  const lastSavedRef = useRef<number>(0);
  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el || !currentVideo) return;
    setCurrentTime(el.currentTime);
    if (user && Math.abs(el.currentTime - lastSavedRef.current) >= 10) {
      lastSavedRef.current = el.currentTime;
      void upsertStudentProgress(user.uid, currentVideo, {
        lastPositionSeconds: Math.floor(el.currentTime),
      });
    }
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    setIsMuted(val === 0);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
    }
  };

  const handleFullscreen = () => {
    const container = playerContainerRef.current;
    if (!container) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void container.requestFullscreen();
    }
  };

  const handleMarkCompleted = async () => {
    if (!currentVideo) return;
    if (!user) {
      await signInWithGoogle();
      return;
    }
    await upsertStudentProgress(user.uid, currentVideo, {
      completed: !(currentProgress?.completed ?? false),
      lastPositionSeconds: Math.floor(currentTime),
    });
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
      {/* Hierarchy Filter Bar */}
      <div className="glass-card rounded-2xl p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Curriculum</label>
          <select
            value={selectedCurriculum}
            onChange={(e) => setSelectedCurriculum(e.target.value as 'kerala_scert' | 'cbse_ncert')}
            className="w-full px-3 min-h-[42px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
          >
            <option value="kerala_scert">Kerala State (SCERT)</option>
            <option value="cbse_ncert">CBSE (NCERT)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Class</label>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(Number(e.target.value))}
            className="w-full px-3 min-h-[42px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
          >
            {Array.from({ length: 10 }, (_, i) => i + 1).map((c) => (
              <option key={c} value={c}>Class {c}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Subject</label>
          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="w-full px-3 min-h-[42px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
          >
            {classSubjects.length === 0 ? (
              <option value="">No subjects added yet</option>
            ) : (
              classSubjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Chapter</label>
          <select
            value={selectedChapterId}
            onChange={(e) => setSelectedChapterId(e.target.value)}
            className="w-full px-3 min-h-[42px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
          >
            {subjectChapters.length === 0 ? (
              <option value="">No chapters added yet</option>
            ) : (
              subjectChapters.map((c) => (
                <option key={c.id} value={c.id}>
                  Ch {c.chapterNumber}: {c.name}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {!currentVideo ? (
        <div className="glass-card rounded-2xl p-8 sm:p-12 text-center space-y-2">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
            No published videos for this selection yet
          </h2>
          <p className="text-sm text-slate-500 dark:text-[#A0A8BC] max-w-md mx-auto">
            Once the Owner uploads and publishes video classes or YouTube lessons for this chapter, they will appear here immediately across all devices.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Main Video Player Column */}
          <div className="lg:col-span-8 space-y-4">
            <div
              ref={playerContainerRef}
              className="bg-[#070912] -mx-3 sm:mx-0 rounded-none sm:rounded-2xl overflow-hidden border-y sm:border border-[#4F8CFF]/30 shadow-2xl"
            >
              {embedVideoUrl ? (
                <div className="aspect-video w-full">
                  <iframe
                    src={embedVideoUrl}
                    title={currentVideo.title}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                  />
                </div>
              ) : (
                <div>
                  <div className="aspect-video w-full bg-black relative flex items-center justify-center">
                    {loadingCloudVideo ? (
                      <div className="text-sm text-[#45C8FF] px-4 text-center">
                        Loading video lesson from permanent cloud storage...
                      </div>
                    ) : cloudVideoError ? (
                      <div className="text-sm text-rose-400 px-4 text-center">{cloudVideoError}</div>
                    ) : (
                      <video
                        ref={videoRef}
                        src={resolvedVideoUrl}
                        poster={resolvedPosterUrl || './src/assets/images/video_lecture_thumb_1795801510006.jpg'}
                        onLoadedMetadata={(e) => {
                          const el = e.currentTarget;
                          setDuration(el.duration || 0);
                          el.playbackRate = playbackRate;
                          const savedSec = currentProgress?.lastPositionSeconds;
                          if (savedSec && savedSec > 5 && savedSec < (el.duration || Infinity)) {
                            el.currentTime = savedSec;
                          }
                        }}
                        onTimeUpdate={handleTimeUpdate}
                        onEnded={() => {
                          setIsPlaying(false);
                          if (user) {
                            void upsertStudentProgress(user.uid, currentVideo, {
                              completed: true,
                              lastPositionSeconds: Math.floor(duration),
                            });
                          }
                        }}
                        playsInline
                        className="w-full h-full object-contain"
                        onClick={togglePlay}
                      />
                    )}
                  </div>
                  <div className="bg-[#101526] text-[#F5F7FF] px-3 sm:px-4 py-2.5 space-y-2 border-t border-[#4F8CFF]/20">
                    <input
                      type="range"
                      min={0}
                      max={duration || 100}
                      value={currentTime}
                      onChange={(e) => {
                        const t = Number(e.target.value);
                        setCurrentTime(t);
                        if (videoRef.current) videoRef.current.currentTime = t;
                      }}
                      className="w-full accent-[#45C8FF] cursor-pointer"
                      aria-label="Video timeline"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                      <div className="flex items-center gap-1.5 sm:gap-3">
                        <button
                          type="button"
                          onClick={togglePlay}
                          aria-label={isPlaying ? 'Pause' : 'Play'}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[#171D30] cursor-pointer"
                        >
                          {isPlaying ? <Pause className="w-4 h-4 text-[#45C8FF]" /> : <Play className="w-4 h-4 text-[#45C8FF]" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVolumeChange(isMuted ? 1 : 0)}
                          aria-label={isMuted ? 'Unmute' : 'Mute'}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[#171D30] cursor-pointer"
                        >
                          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={isMuted ? 0 : volume}
                          onChange={(e) => handleVolumeChange(Number(e.target.value))}
                          className="w-20 accent-[#45C8FF] cursor-pointer hidden sm:block"
                          aria-label="Volume"
                        />
                        <span className="font-mono-tabular text-xs text-[#A0A8BC]">
                          {formatTime(currentTime)} / {formatTime(duration || currentVideo.durationSeconds || 0)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <select
                          value={playbackRate}
                          onChange={(e) => handleSpeedChange(Number(e.target.value))}
                          aria-label="Playback Speed"
                          className="bg-[#171D30] text-xs rounded-lg px-2.5 min-h-[38px] border border-[#4F8CFF]/30 text-[#F5F7FF] tabular-nums"
                        >
                          <option value={0.75}>0.75x</option>
                          <option value={1}>1x</option>
                          <option value={1.25}>1.25x</option>
                          <option value={1.5}>1.5x</option>
                          <option value={2}>2x</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleFullscreen}
                          aria-label="Fullscreen"
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[#171D30] cursor-pointer"
                        >
                          <Maximize2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Video Metadata & Navigation Actions */}
            <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs text-slate-500 dark:text-[#45C8FF]">
                    {currentVideo.curriculumId === 'kerala_scert' ? 'Kerala SCERT' : 'CBSE NCERT'} · Class {currentVideo.classNumber}
                    {currentVideo.chapterName ? ` · ${currentVideo.chapterName}` : ''}
                  </div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
                    {currentVideo.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    disabled={!prevVideo}
                    onClick={() => prevVideo && setActiveVideoMaterial(prevVideo)}
                    className="btn-3d inline-flex items-center justify-center gap-1 px-3 min-h-[40px] text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 text-slate-700 dark:text-[#F5F7FF] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={!nextVideo}
                    onClick={() => nextVideo && setActiveVideoMaterial(nextVideo)}
                    className="btn-3d inline-flex items-center justify-center gap-1 px-3 min-h-[40px] text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 text-slate-700 dark:text-[#F5F7FF] disabled:opacity-40 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleMarkCompleted()}
                    className={`btn-3d inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] text-xs rounded-lg border cursor-pointer flex-1 sm:flex-none ${
                      currentProgress?.completed
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                        : 'btn-gradient-primary'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{currentProgress?.completed ? 'Completed' : 'Mark as Completed'}</span>
                  </button>
                </div>
              </div>

              {currentVideo.description && (
                <p className="text-sm text-slate-600 dark:text-[#A0A8BC] leading-relaxed whitespace-pre-line">
                  {currentVideo.description}
                </p>
              )}
            </div>
          </div>

          {/* Playlist & Related Videos Sidebar */}
          <div className="lg:col-span-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-5 sm:gap-6">
            <div className="glass-card rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#4F8CFF]/15 flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  Chapter Playlist
                </h3>
                <span className="text-xs text-slate-500 dark:text-[#45C8FF] tabular-nums">
                  {chapterPlaylist.length} videos
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15 max-h-[420px] overflow-y-auto">
                {chapterPlaylist.map((vid, idx) => {
                  const active = vid.id === currentVideo.id;
                  const prog = progressMap.get(vid.id);
                  return (
                    <button
                      key={vid.id}
                      type="button"
                      onClick={() => setActiveVideoMaterial(vid)}
                      className={`w-full text-left p-3 flex items-start gap-3 transition-colors cursor-pointer ${
                        active ? 'bg-sky-50 dark:bg-[#4F8CFF]/20' : 'hover:bg-slate-50 dark:hover:bg-[#171D30]/70'
                      }`}
                    >
                      <CloudMediaImg
                        src={vid.thumbnailUrl || './src/assets/images/video_lecture_thumb_1795801510006.jpg'}
                        fallbackSrc="./src/assets/images/video_lecture_thumb_1795801510006.jpg"
                        alt={vid.title}
                        className="w-20 h-12 rounded object-cover shrink-0 bg-slate-800"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 dark:text-[#F5F7FF] line-clamp-2">
                          {idx + 1}. {vid.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#A0A8BC] mt-1 tabular-nums">
                          {vid.durationSeconds ? formatTime(vid.durationSeconds) : 'Video'}
                          {prog?.completed ? ' · Completed' : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {relatedVideos.length > 0 && (
              <div className="glass-card rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-[#4F8CFF]/15">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                    Related Videos
                  </h3>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
                  {relatedVideos.map((vid) => (
                    <button
                      key={vid.id}
                      type="button"
                      onClick={() => setActiveVideoMaterial(vid)}
                      className="w-full text-left p-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#171D30]/70 cursor-pointer"
                    >
                      <Play className="w-4 h-4 text-[#45C8FF] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-slate-900 dark:text-[#F5F7FF] truncate">
                          {vid.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#A0A8BC]">
                          Class {vid.classNumber}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

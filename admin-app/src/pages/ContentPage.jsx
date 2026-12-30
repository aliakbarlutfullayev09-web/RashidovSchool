import React, { useState } from 'react';
import SubjectBuilder from '../components/SubjectBuilder';
import CourseBuilder from '../components/CourseBuilder';
import LessonBuilder from '../components/LessonBuilder';
import QuizBuilder from '../components/QuizBuilder';
import { ArrowLeft } from 'lucide-react';
import GlassButton from '../components/liquid-glass/glass-button';
import KontentBookIcon from '../components/icons/KontentBookIcon';

export default function ContentPage({ user }) {
  const isSuperAdmin = user?.role === 'superadmin' || user?.role === 'admin';
  const initialView = isSuperAdmin ? 'subjects' : 'courses';
  
  const [view, setView] = useState(initialView); // subjects, courses, lessons, quiz
  const [selectedSubject, setSelectedSubject] = useState(
    isSuperAdmin ? null : { id: user?.assigned_subject_id || 1, name: 'Biologiya' }
  );
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [selectedLesson, setSelectedLesson] = useState(null);

  const handleSelectSubject = (subject) => {
    setSelectedSubject(subject);
    setView('courses');
  };

  const handleSelectCourse = (course) => {
    setSelectedCourse(course);
    setView('lessons');
  };

  const handleSelectLesson = (lesson) => {
    setSelectedLesson(lesson);
    setView('quiz');
  };

  const handleBack = () => {
    if (view === 'quiz') setView('lessons');
    if (view === 'lessons') {
      setView('courses');
      setSelectedCourse(null);
    }
    if (view === 'courses' && isSuperAdmin) {
      setView('subjects');
      setSelectedSubject(null);
    }
  };

  return (
    <div className="space-y-6 pb-20 text-white">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          {view !== 'subjects' && isSuperAdmin && (
            <GlassButton
              size="icon"
              material="clear"
              pull={false}
              onClick={handleBack}
              aria-label="Orqaga"
            >
              <ArrowLeft className="w-5 h-5" />
            </GlassButton>
          )}
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
              <KontentBookIcon className="w-8 h-8" />
              <span>Kontent boshqaruvi</span>
            </h1>
          </div>
        </div>
      </div>
      
      {view === 'subjects' && <SubjectBuilder onSelectSubject={handleSelectSubject} />}
      {view === 'courses' && (
        <CourseBuilder
          user={user}
          subjectId={selectedSubject?.id || 1}
          subjectName={selectedSubject?.name || 'Biologiya'}
          onSelectCourse={handleSelectCourse}
          onBack={isSuperAdmin ? handleBack : undefined}
        />
      )}
      {view === 'lessons' && <LessonBuilder courseId={selectedCourse?.id} courseName={selectedCourse?.title} onSelectLesson={handleSelectLesson} onBack={handleBack} />}
      {view === 'quiz' && <QuizBuilder lessonId={selectedLesson?.id} lessonName={selectedLesson?.title} courseName={selectedCourse?.title} onBack={handleBack} />}
    </div>
  );
}


-- Ensure questions.image_url exists (referenced by get_lesson_questions RPC and admin QuizBuilder)
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS image_url TEXT;

-- Refresh PostgREST schema cache so the API recognizes the column immediately
NOTIFY pgrst, 'reload schema';

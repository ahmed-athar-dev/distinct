# تصميم قاعدة البيانات (ERD) — Distinct

قاعدة الهدف: PostgreSQL (Supabase) اعتبارًا من الإصدار 1.5/2. في الإصدار 1 تنعكس نفس الكيانات كملفات JSON في `data/` وملف الطالب في localStorage، بنفس المفاتيح، حتى يكون الترحيل مباشرًا.

## 1. المخطط العلائقي

```
countries ──┐
            │ 1:N
stages ─────┼── curricula ──┐        (المراحل/المناهج)
            │               │ 1:N
universities┘               ▼
                    grade_levels ──┐
                                   │ 1:N
subjects ──────────────── subject_offerings ──┐
   │ 1:N                                        │
   ▼                                             ▼
topics ──1:N── lessons ──N:M── lesson_prerequisites (خريطة المعرفة)
                  │ 1:N
                  ├── resources ──1:N── resource_reports
                  │      │ N:1
                  │      ▼
                  │   teachers ──1:N── teacher_links
                  │
                  ├── quizzes ──1:N── questions ──1:N── choices
                  │      │ 1:N
                  │      ▼
                  │   quiz_attempts ──1:N── attempt_answers
                  │
profiles ──1:N────┤ (المستخدمون)
   │              │
   ├──1:N── student_subjects (مواد الطالب)
   ├──1:N── mastery (إتقان موضوع: نسبة + محاولات + آخر تقييم)
   ├──1:N── study_sessions / exams_schedule / weekly_goals (المنظم)
   ├──1:N── tutor_sessions ──1:N── tutor_messages
   ├──1:N── uploads (افهم من أي مصدر) ──1:N── documents ──1:N── doc_chunks (RAG embeddings)
   └──1:N── reports (بلاغات عامة)

community_groups ──1:N── posts ──1:N── comments   (الإصدار 3)
                        └──1:N── content_reports
```

## 2. الجداول والأعمدة الرئيسية

| الجدول | الأعمدة الأساسية | ملاحظات |
|---|---|---|
| countries | id, name_ar, name_en, code | بيانات مرجعية |
| stages | id, country_id, name_ar, order | ابتدائية/إعدادية/ثانوية/توجيهي/جامعي |
| curricula | id, stage_id, name_ar | منهاج فلسطيني… |
| grade_levels | id, curriculum_id, name_ar, order | صف/سنة/فرع |
| universities | id, country_id, name_ar | |
| subjects | id, name_ar, name_en, icon, color | مرجعية مستقلة عن المرحلة |
| subject_offerings | id, subject_id, grade_level_id, university_id?, major? | ربط مادة بصف/تخصص |
| topics | id, offering_id, name_ar, order | |
| lessons | id, topic_id, title_ar, summary, order, est_minutes | |
| lesson_prerequisites | lesson_id, requires_lesson_id | يبني KNOWLEDGE MAP |
| teachers | id, name, bio, style, language | بلا ترتيب مختلق |
| teacher_links | id, teacher_id, kind, url | قنوات رسمية فقط |
| resources | id, lesson_id?, offering_id, teacher_id?, type, title, description, url, language, reliability, verified_at, status | status: active/reported/broken |
| resource_reports | id, resource_id, reason, created_at, status | |
| quizzes | id, lesson_id?, offering_id?, kind (level/placement/comprehensive), time_limit? | |
| questions | id, quiz_id, type(mcq/tf), body, explanation, topic_id, difficulty | الشرح إلزامي |
| choices | id, question_id, body, is_correct | |
| profiles | id (auth.users), display_name, role, country_id, stage_id, grade_level_id, university_id?, major?, goal, birth_year?, guardian_consent? | role: student/teacher/moderator/admin |
| student_subjects | profile_id, offering_id | |
| quiz_attempts | id, profile_id, quiz_id, score, total, started_at, finished_at | |
| attempt_answers | attempt_id, question_id, choice_id?, is_correct | دليل التحليل |
| mastery | profile_id, topic_id, pct, attempts, last_at, confidence | لا حكم بلا محاولات |
| study_sessions | id, profile_id, offering_id, weekday, start_min, duration_min, done | |
| exams_schedule | id, profile_id, offering_id, title, exam_at | |
| weekly_goals | id, profile_id, week_start, title, done | |
| tutor_sessions | id, profile_id, mode, lesson_id?, created_at | |
| tutor_messages | id, session_id, role, content, sources? | مصادر عند RAG |
| uploads | id, profile_id, kind, status | LEARN FROM ANYTHING |
| documents | id, upload_id?, title, source_ref, pages? | |
| doc_chunks | id, document_id, page?, content, embedding vector | pgvector |
| community_groups / posts / comments / content_reports | … | الإصدار 3 + إشراف |

## 3. قواعد سلامة
- RLS على كل جدول فيه profile_id: الطالب يرى/يكتب صفوفه فقط.
- المحتوى المرجعي (stages/subjects/lessons/resources) قراءة للجميع، كتابة لدور moderator/admin فقط.
- mastery لا يُكتب إلا من دالة خادم تحسب من attempt_answers (لا يزوّره العميل).
- doc_chunks: فهرسة ivfflat على embedding؛ الاسترجاع يُقيَّد بمناهج الطالب.

## 4. مقابلة الإصدار 1 (JSON)
| جدول الهدف | ملف/مفتاح الإصدار 1 |
|---|---|
| stages/curricula/grade_levels/subjects/topics/lessons/prerequisites | `data/curriculum.json` |
| teachers/teacher_links | `data/teachers.json` |
| resources | `data/resources.json` |
| quizzes/questions/choices | `data/quizzes.json` |
| profiles | localStorage `nabiq.profile` |
| quiz_attempts/attempt_answers/mastery | localStorage `nabiq.results` |
| study_sessions/exams_schedule/weekly_goals | localStorage `nabiq.planner` |

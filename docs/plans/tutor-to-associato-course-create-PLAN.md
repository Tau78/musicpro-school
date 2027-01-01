# Tutore → allievo da creazione corso

**STATUS: IN CORSO (via Mauro 2027-01-01)**

## Obiettivo

Staff crea corso e aggiunge tutore/contatto come allievo: dialog promo, quota segnalabile (online / contanti / bonifico), email post-save con magic link, checkout quota + primo pacchetto dove serve.

## Scope v1

- `classifyMemberForCourseEnrollment`, API profilo + promo
- `course-create-form`: dialog, quota inline, invio promo dopo `createCourse`
- `sendCourseEnrollmentPromo` + token lezioni su iscrizione
- Fix band `from-companions` (booker in allowed set)

## Fuori scope

- Mobile `create-lesson-sheet`, gate visibilità corso pre-quota
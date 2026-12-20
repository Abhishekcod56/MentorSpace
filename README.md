# MentorSpace – One-to-One Online Mentoring Platform

## 1. Project Overview

MentorSpace is a web-based one-to-one mentoring platform designed to connect mentors with students through private, interactive online sessions.

The platform provides a collaborative environment where mentors can guide students, communicate in real time, share code, and conduct live video or audio sessions.

MentorSpace aims to make online mentoring simple, accessible, and effective, especially for beginners who need individual guidance and practical learning support.

## 2. Problem Statement

Students often face difficulties when learning programming and other technical skills independently. They may struggle to get individual attention, communicate their doubts, or receive practical guidance.

Traditional online learning platforms mainly focus on recorded lectures or group-based learning. They may not provide the personalized interaction required by beginners.

MentorSpace addresses this problem by providing a private one-to-one mentoring environment where a mentor and a student can interact and work together in real time.

## 3. Project Objectives

- Provide a platform for one-to-one online mentoring.
- Allow mentors to create meeting invitations.
- Allow students to join available mentoring sessions.
- Enable real-time communication through chat.
- Support live video and audio interaction.
- Provide a collaborative code editor for practical learning.
- Allow mentors and students to work on code together.
- Make the platform simple and beginner-friendly.

## 4. Technologies Used

### Frontend
- **Next.js** – React-based framework for building the web application.
- **React.js** – Component-based user interface development.
- **JavaScript** – Application logic and interactivity.
- **Tailwind CSS** – Styling and responsive user interface.
- **Lucide React** – Icons and interface elements.
- **Monaco Editor** – Collaborative code editing interface.

### Backend
- **Node.js** – JavaScript runtime environment.
- **Express.js** – Backend server and API framework.
- **Socket.IO** – Real-time communication between users.

### Database and Authentication
- **Supabase** – Backend-as-a-Service platform.
- **PostgreSQL** – Relational database for storing user profiles, meetings, and messages.
- **Supabase Auth** – User registration and authentication.

### Real-Time Communication
- **WebRTC** – Peer-to-peer audio and video communication.
- **Socket.IO** – Real-time messaging, editor synchronization, and cursor updates.

## 5. Main Features

### User Authentication
- User registration and login.
- Separate mentor and student roles.
- Secure authentication using Supabase Auth.
- Logout functionality.

### Mentor Dashboard
- Create mentoring meetings.
- Generate meeting invitations.
- View created meetings.
- Monitor meeting status.
- Enter active mentoring sessions.
- End meetings.

### Student Dashboard
- View and join available mentoring meetings.
- Join sessions using meeting invitations.
- View assigned meetings.
- Leave an ongoing mentoring session.

### Private One-to-One Meetings
- Each meeting supports one mentor and one assigned student.
- Students can claim available meetings.
- Meeting access is restricted to the assigned participants.
- Students can leave a meeting, allowing another student to join if the meeting is reopened.

### Real-Time Chat
- Instant communication between mentor and student.
- Meeting-specific message history.
- Messages are associated with the relevant meeting and student assignment.

### Video and Audio Calling
- Live communication using WebRTC.
- Direct audio and video interaction between mentor and student.
- Peer connection coordination through Socket.IO.

### Collaborative Code Editor
- Shared code editing using Monaco Editor.
- Real-time code synchronization.
- Live cursor updates.
- Allows mentors to demonstrate solutions while students follow along.

## 6. How the Application Works

### Step 1: Registration and Login
Users register on MentorSpace and select their role as either a mentor or a student. Supabase Auth manages authentication, while user profile information is stored in PostgreSQL.

### Step 2: Meeting Creation
A mentor logs in and creates a new mentoring meeting. The system generates a meeting invitation that can be shared with a student.

### Step 3: Student Joins a Meeting
A student logs in and uses the meeting invitation to join an available session. The backend verifies the student's role and checks whether the meeting is available before assigning the student.

### Step 4: Private Mentoring Room
After joining, the mentor and assigned student enter a private meeting room. The backend verifies their identities and meeting permissions before allowing access.

### Step 5: Real-Time Interaction
Inside the meeting room, both participants can:
- Communicate through real-time chat.
- Start video and audio communication.
- Write and edit code together.
- View live code changes and cursor movements.

### Step 6: Meeting Completion
The student can leave the session. The meeting can then become available for another student. The mentor can permanently end the meeting, changing its status to completed.

## 7. System Architecture

The application follows a client-server architecture.

```text
                 MentorSpace
                      |
          +-----------+-----------+
          |                       |
     Next.js Frontend        Supabase
          |                       |
          |                  Authentication
          |                  PostgreSQL DB
          |
     Node.js Backend
       Express.js
       Socket.IO
          |
     +----+----------------+
     |         |           |
  Real-Time   WebRTC    Shared Code
    Chat      Calling    Editor
     |         |           |
     +---------+-----------+
               |
        Mentor and Student
```

## 8. Database Overview

MentorSpace uses PostgreSQL through Supabase.

Important database entities include:

- **Profiles:** Stores user information and roles.
- **Meetings:** Stores meeting details, mentor assignments, student assignments, and meeting status.
- **Messages:** Stores meeting-related chat messages and participant assignment information.

Database relationships and access policies help ensure that users can access only the information permitted to their roles and meeting participation.

## 9. Security and Access Control

- Supabase Auth handles user authentication.
- Role-based checks distinguish mentors and students.
- Meeting participation is verified on the backend.
- Only authorized participants can access a private meeting room.
- Database Row Level Security (RLS) policies control access to protected records.
- Backend secret keys are kept on the server and are not exposed to the frontend.

## 10. Future Scope

Possible future improvements include:

- Screen sharing.
- Session scheduling and calendar integration.
- Meeting notifications.
- Mentor ratings and feedback.
- Session recordings, with participant consent.
- File and document sharing.
- Multiple programming language support.
- Improved mentor and student analytics.

## 11. Conclusion

MentorSpace is designed to make personalized online learning more interactive and accessible. By combining real-time communication, video and audio calling, and collaborative code editing, it provides a practical environment for mentors and students to learn and work together.

The project demonstrates the integration of modern web technologies, real-time communication, authentication, and database management in a single mentoring application.

---

**Project Name:** MentorSpace  
**Project Type:** Full-Stack Web Application  
**Primary Purpose:** One-to-One Online Mentoring and Collaborative Learning
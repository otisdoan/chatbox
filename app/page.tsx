"use client";

import { useAuth } from "@/contexts/AuthContext";
import LoginForm from "@/components/LoginForm";
import ChatRoom from "@/components/ChatRoom";

export default function Home() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <div className="text-lg">Đang tải...</div>
      </div>
    );
  }

  return user ? <ChatRoom /> : <LoginForm />;
}

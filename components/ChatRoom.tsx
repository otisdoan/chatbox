"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { Send, LogOut } from "lucide-react";

interface Message {
  id: string;
  content: string;
  created_at: string;
  user_id: string;
  room_id: string;
  profiles: {
    username: string;
    avatar_url?: string;
  };
}

interface Room {
  id: string;
  name: string;
  description?: string;
}

export default function ChatRoom() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [showCreateRoomModal, setShowCreateRoomModal] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [error, setError] = useState("");
  const { user, signOut } = useAuth();

  // Helper function để đảm bảo profile tồn tại
  const ensureProfileExists = async () => {
    if (!user) return false;

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .single();

    if (profileError) {
      console.log("Profile not found, creating profile first:", profileError);
      // Tạo profile nếu chưa có
      const { error: createProfileError } = await supabase
        .from("profiles")
        .insert({
          id: user.id,
          username:
            user.user_metadata?.username || user.email?.split("@")[0] || "user",
          full_name:
            user.user_metadata?.full_name ||
            user.email?.split("@")[0] ||
            "User",
        });

      if (createProfileError) {
        console.error("Error creating profile:", createProfileError);
        return false;
      }
    }
    return true;
  };

  useEffect(() => {
    fetchRooms();
  }, []);

  useEffect(() => {
    if (selectedRoom) {
      fetchMessages(selectedRoom);
      subscribeToMessages(selectedRoom);
    }
  }, [selectedRoom]);

  const fetchRooms = async () => {
    const { data, error } = await supabase
      .from("rooms")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) console.error("Error fetching rooms:", error);
    else setRooms(data || []);
    setLoading(false);
  };

  const fetchMessages = async (roomId: string) => {
    const { data, error } = await supabase
      .from("messages")
      .select(
        `
        *,
        profiles!messages_user_id_fkey (
          username,
          avatar_url
        )
      `
      )
      .eq("room_id", roomId)
      .order("created_at", { ascending: true });

    if (error) console.error("Error fetching messages:", error);
    else setMessages(data || []);
  };

  const subscribeToMessages = (roomId: string) => {
    console.log("Subscribing to messages for room:", roomId);
    const channel = supabase
      .channel(`room:${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          console.log("New message received:", payload);
          const newMessage = payload.new as Message;
          setMessages((prev) => {
            console.log("Adding message to state:", newMessage);
            return [...prev, newMessage];
          });
        }
      )
      .subscribe((status) => {
        console.log("Subscription status:", status);
      });

    return () => {
      console.log("Unsubscribing from room:", roomId);
      supabase.removeChannel(channel);
    };
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !selectedRoom || !user) {
      console.log("Missing data:", { newMessage, selectedRoom, user: !!user });
      return;
    }

    console.log("Sending message:", {
      newMessage,
      selectedRoom,
      userId: user.id,
    });

    // Đảm bảo profile tồn tại trước khi gửi tin nhắn
    const profileExists = await ensureProfileExists();
    if (!profileExists) {
      console.error("Profile does not exist and could not be created");
      return;
    }

    // Optimistic update - hiển thị tin nhắn ngay lập tức
    const tempMessage: Message = {
      id: `temp-${Date.now()}`,
      content: newMessage.trim(),
      created_at: new Date().toISOString(),
      user_id: user.id,
      room_id: selectedRoom,
      profiles: {
        username:
          user.user_metadata?.username || user.email?.split("@")[0] || "user",
        avatar_url: user.user_metadata?.avatar_url,
      },
    };

    setMessages((prev) => [...prev, tempMessage]);
    setNewMessage("");

    const { data, error } = await supabase
      .from("messages")
      .insert({
        room_id: selectedRoom,
        user_id: user.id,
        content: newMessage.trim(),
      })
      .select();

    if (error) {
      console.error("Error sending message:", error);
      // Xóa tin nhắn tạm nếu có lỗi
      setMessages((prev) => prev.filter((msg) => msg.id !== tempMessage.id));
      setNewMessage(newMessage.trim()); // Khôi phục tin nhắn
    } else {
      console.log("Message sent successfully:", data);
      // Thay thế tin nhắn tạm bằng tin nhắn thật
      if (data && data[0]) {
        setMessages((prev) =>
          prev.map((msg) => (msg.id === tempMessage.id ? data[0] : msg))
        );
      }
    }
  };

  const createRoom = async () => {
    if (!roomName.trim() || !user) return;

    setError("");
    // Đảm bảo profile tồn tại trước khi tạo phòng
    const profileExists = await ensureProfileExists();
    if (!profileExists) {
      setError("Không thể tạo profile. Vui lòng thử lại.");
      return;
    }

    const { error } = await supabase.from("rooms").insert({
      name: roomName.trim(),
      created_by: user.id,
    });

    if (error) {
      console.error("Error creating room:", error);
      setError("Không thể tạo phòng. Vui lòng thử lại.");
    } else {
      setRoomName("");
      setShowCreateRoomModal(false);
      fetchRooms();
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen">
        Đang tải...
      </div>
    );
  }

  // Debug info
  console.log("ChatRoom state:", {
    rooms: rooms.length,
    selectedRoom,
    messages: messages.length,
    user: user?.id,
    loading,
  });

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar */}
      <div className="w-1/4 bg-white border-r border-gray-200 flex flex-col">
        <div className="p-4 border-b border-gray-200">
          <h1 className="text-xl font-bold">Chat App</h1>
          <button
            onClick={signOut}
            className="mt-2 flex items-center text-sm text-gray-600 hover:text-gray-800"
          >
            <LogOut className="w-4 h-4 mr-1" />
            Đăng xuất
          </button>
        </div>

        <div className="p-4">
          <button
            onClick={() => setShowCreateRoomModal(true)}
            className="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700"
          >
            Tạo phòng mới
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {rooms.map((room) => (
            <div
              key={room.id}
              onClick={() => setSelectedRoom(room.id)}
              className={`p-4 border-b border-gray-200 cursor-pointer hover:bg-gray-50 ${
                selectedRoom === room.id ? "bg-blue-50" : ""
              }`}
            >
              <h3 className="font-medium">{room.name}</h3>
              {room.description && (
                <p className="text-sm text-gray-600">{room.description}</p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col">
        {selectedRoom ? (
          <>
            <div className="bg-white border-b border-gray-200 p-4">
              <h2 className="text-lg font-semibold">
                {rooms.find((r) => r.id === selectedRoom)?.name}
              </h2>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${
                    message.user_id === user?.id
                      ? "justify-end"
                      : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                      message.user_id === user?.id
                        ? "bg-blue-600"
                        : "bg-gray-200"
                    }`}
                    style={{
                      color:
                        message.user_id === user?.id ? "#ffffff" : "#000000",
                    }}
                  >
                    <p className="text-sm font-medium">
                      {message.profiles?.username}
                    </p>
                    <p>{message.content}</p>
                    <p className="text-xs opacity-75 mt-1">
                      {new Date(message.created_at).toLocaleTimeString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={sendMessage}
              className="bg-white border-t border-gray-200 p-4"
            >
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Nhập tin nhắn..."
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 flex items-center"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-500">
            <p>Chọn một phòng chat để bắt đầu</p>
          </div>
        )}
      </div>

      {/* Modal tạo phòng */}
      {showCreateRoomModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-96 max-w-md mx-4">
            <h3 className="text-lg font-semibold mb-4">Tạo phòng chat mới</h3>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Tên phòng
              </label>
              <input
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Nhập tên phòng..."
                autoFocus
              />
            </div>

            {error && (
              <div
                className="mb-4 text-red-600 text-sm"
                style={{ color: "#dc2626" }}
              >
                {error}
              </div>
            )}

            <div className="flex space-x-3">
              <button
                onClick={createRoom}
                disabled={!roomName.trim()}
                className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Tạo phòng
              </button>
              <button
                onClick={() => {
                  setShowCreateRoomModal(false);
                  setRoomName("");
                  setError("");
                }}
                className="flex-1 bg-gray-300 text-gray-700 py-2 px-4 rounded-md hover:bg-gray-400"
              >
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

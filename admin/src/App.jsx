import React, { useEffect, useState } from "react";
import axios from "axios";
import Navbar from "./components/Navbar";
import Sidebar from "./components/Sidebar";
import { Routes, Route, Navigate } from "react-router-dom";
import Add from "./pages/Add";
import List from "./pages/List";
import Orders from "./pages/Orders";
import Payments from "./pages/Payments";
import Profile from "./pages/Profile";
import Login from "./components/Login";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

export const backendUrl = import.meta.env.VITE_BACKEND_URL || "http://localhost:4000";
export const currency = 'BDT ';

const App = () => {
  const [token, setToken] = useState(
    localStorage.getItem("token") ? localStorage.getItem("token") : ""
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [adminProfile, setAdminProfile] = useState({
    name: "Master Admin",
    email: "admin@gmail.com",
    role: "Store Administrator",
    phone: "",
    bio: "",
    avatar: "",
  });

  useEffect(() => {
    if (token) {
      localStorage.setItem("token", token);
    } else {
      localStorage.removeItem("token");
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    axios
      .get(`${backendUrl}/api/user/admin/profile`, { headers: { token } })
      .then((res) => {
        if (active && res.data.success && res.data.profile) {
          setAdminProfile(res.data.profile);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    const interceptor = axios.interceptors.response.use((response) => {
      const data = response?.data;
      if (
        data &&
        data.success === false &&
        (data.authError || /invalid signature|jwt expired|jwt malformed/i.test(data.message || ""))
      ) {
        localStorage.removeItem("token");
        setToken((prev) => {
          if (prev) {
            toast.error("Admin session expired. Please sign in again.");
          }
          return "";
        });
      }
      return response;
    });

    return () => {
      axios.interceptors.response.eject(interceptor);
    };
  }, []);

  return (
    <div className="bg-slate-50/70 min-h-screen text-slate-900 flex flex-col w-full pb-16 md:pb-0">
      <ToastContainer position="top-right" autoClose={3000} theme="light" />
      {token === "" ? (
        <Login setToken={setToken} />
      ) : (
        <>
          <Navbar
            setToken={setToken}
            sidebarOpen={sidebarOpen}
            setSidebarOpen={setSidebarOpen}
            adminProfile={adminProfile}
          />
          <div className="flex w-full flex-1 relative">
            <Sidebar sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
            <main className="flex-1 w-full p-3.5 sm:p-6 lg:p-8 overflow-x-hidden">
              <Routes>
                <Route path="/" element={<Navigate to="/list" replace />} />
                <Route path="/add" element={<Add token={token} />} />
                <Route path="/list" element={<List token={token} />} />
                <Route path="/orders" element={<Orders token={token} />} />
                <Route path="/payments" element={<Payments token={token} />} />
                <Route
                  path="/profile"
                  element={
                    <Profile
                      token={token}
                      adminProfile={adminProfile}
                      setAdminProfile={setAdminProfile}
                    />
                  }
                />
              </Routes>
            </main>
          </div>
        </>
      )}
    </div>
  );
};

export default App;

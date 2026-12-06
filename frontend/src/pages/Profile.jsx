import React, { useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import Title from "../components/Title";
import { ShopContext } from "../context/ShopContext";

const Profile = () => {
  const { backendUrl, token, userProfile, setUserProfile, fetchUserProfile } =
    useContext(ShopContext);

  const fileInputRef = useRef(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (token && !userProfile) {
      fetchUserProfile(token);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (userProfile) {
      setName(userProfile.name || "");
      setEmail(userProfile.email || "");
      setPhone(userProfile.phone || "");
      setAddress(userProfile.address || "");
      setAvatarPreview((prev) => (prev && prev.startsWith("blob:") ? prev : userProfile.avatar || ""));
      setRemoveAvatar(false);
    }
  }, [userProfile]);

  useEffect(() => {
    return () => {
      if (avatarPreview && avatarPreview.startsWith("blob:")) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be smaller than 5MB");
      return;
    }
    if (avatarPreview && avatarPreview.startsWith("blob:")) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    setRemoveAvatar(false);
  };

  const handleRemoveAvatar = () => {
    if (avatarPreview && avatarPreview.startsWith("blob:")) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarFile(null);
    setAvatarPreview("");
    setRemoveAvatar(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Full name is required");
      return;
    }

    try {
      setSavingProfile(true);
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("phone", phone.trim());
      formData.append("address", address.trim());
      if (avatarFile) {
        formData.append("avatar", avatarFile);
      } else if (removeAvatar) {
        formData.append("removeAvatar", "true");
      }

      const response = await axios.put(`${backendUrl}/api/user/profile`, formData, {
        headers: { token },
      });

      if (response.data.success) {
        setUserProfile(response.data.user);
        setAvatarFile(null);
        setRemoveAvatar(false);
        toast.success("Profile updated successfully!");
      } else {
        toast.error(response.data.message || "Failed to update profile");
      }
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      toast.error("Please fill in your current and new password");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }

    try {
      setSavingPassword(true);
      const response = await axios.put(
        `${backendUrl}/api/user/profile`,
        { currentPassword, newPassword },
        { headers: { token } }
      );

      if (response.data.success) {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        toast.success("Password changed successfully!");
      } else {
        toast.error(response.data.message || "Failed to change password");
      }
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setSavingPassword(false);
    }
  };

  if (!token) {
    return (
      <div className="border-t border-gray-100 py-24 min-h-[60vh]">
        <div className="w-5xl mx-auto text-center flex flex-col items-center gap-4">
          <p className="text-gray-500">Please sign in to view and edit your profile.</p>
          <Link
            to="/login"
            className="bg-black text-white px-8 py-3 text-xs font-semibold tracking-wider uppercase rounded hover:bg-gray-800 transition"
          >
            SIGN IN
          </Link>
        </div>
      </div>
    );
  }

  const initial = (name || email || "U").trim().charAt(0).toUpperCase();

  return (
    <div className="border-t border-gray-100 pt-10 pb-16 min-h-[70vh]">
      <div className="max-w-7xl mx-auto w-full">
        <div className="text-2xl mb-8">
          <Title text1={"MY"} text2={"PROFILE"} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 items-start">
          {/* Left: Avatar & Account Overview */}
          <div className="bg-white border border-gray-200 rounded-2xl p-6 flex flex-col items-center text-center shadow-xs">
            <div className="relative group">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt={name || "User avatar"}
                  className="w-28 h-28 rounded-full object-cover border-2 border-gray-200 shadow-sm"
                />
              ) : (
                <div className="w-28 h-28 rounded-full bg-black text-white flex items-center justify-center text-3xl font-bold shadow-sm">
                  {initial}
                </div>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-black text-white border-2 border-white flex items-center justify-center shadow-md hover:bg-gray-800 transition cursor-pointer"
                title="Change profile photo"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
                </svg>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            <h2 className="mt-4 text-lg font-bold text-gray-900">{name || "TexHunt Member"}</h2>
            <p className="text-xs text-gray-500 mt-0.5">{email}</p>

            <div className="flex items-center gap-2 mt-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-1.5 text-xs font-semibold border border-gray-300 rounded-lg hover:bg-gray-50 transition cursor-pointer"
              >
                Upload Photo
              </button>
              {avatarPreview && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  className="px-3.5 py-1.5 text-xs font-semibold text-rose-600 border border-rose-200 bg-rose-50/60 rounded-lg hover:bg-rose-100/70 transition cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>

            <p className="text-[11px] text-gray-400 mt-3">
              JPG, PNG or WEBP • Max 5MB
            </p>

            <div className="w-full border-t border-gray-100 mt-6 pt-5 flex flex-col gap-2">
              <Link
                to="/orders"
                className="w-full py-2.5 px-4 rounded-lg border border-gray-200 text-xs font-semibold uppercase tracking-wider text-gray-700 hover:bg-gray-50 transition"
              >
                My Orders
              </Link>
              <Link
                to="/cart"
                className="w-full py-2.5 px-4 rounded-lg border border-gray-200 text-xs font-semibold uppercase tracking-wider text-gray-700 hover:bg-gray-50 transition"
              >
                Shopping Bag
              </Link>
            </div>
          </div>

          {/* Right: Edit Forms */}
          <div className="lg:col-span-2 flex flex-col gap-6">
            {/* Personal Information Form */}
            <form
              onSubmit={handleSaveProfile}
              className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-xs"
            >
              <h3 className="text-base font-bold text-gray-900 mb-1">Personal Information</h3>
              <p className="text-xs text-gray-400 mb-6">
                Update your name, profile photo, phone number, and default shipping address.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm outline-none focus:border-black transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    disabled
                    value={email}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-200 bg-gray-50 text-gray-500 text-sm cursor-not-allowed"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 017XXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm outline-none focus:border-black transition"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1.5">
                    Default Shipping Address
                  </label>
                  <textarea
                    rows={3}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House, Road, Area, District..."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm outline-none focus:border-black transition resize-none"
                  />
                </div>
              </div>

              <div className="mt-6 flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="bg-black text-white px-7 py-3 rounded-lg text-xs font-bold tracking-widest uppercase hover:bg-gray-800 transition active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {savingProfile ? "SAVING..." : "SAVE CHANGES"}
                </button>
              </div>
            </form>

            {/* Security / Password Form */}
            <form
              onSubmit={handleChangePassword}
              className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-xs"
            >
              <h3 className="text-base font-bold text-gray-900 mb-1">Change Password</h3>
              <p className="text-xs text-gray-400 mb-6">
                Use a strong password of at least 8 characters to keep your account secure.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1.5">
                    Current Password
                  </label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm outline-none focus:border-black transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1.5">
                    New Password
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min. 8 characters"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm outline-none focus:border-black transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm outline-none focus:border-black transition"
                  />
                </div>
              </div>

              <div className="mt-6 flex justify-end">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="border border-black text-black px-7 py-3 rounded-lg text-xs font-bold tracking-widest uppercase hover:bg-black hover:text-white transition active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {savingPassword ? "UPDATING..." : "UPDATE PASSWORD"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;

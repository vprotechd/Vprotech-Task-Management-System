import { useEffect, useRef } from 'react';
import { Outlet } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import useAuth from '../hooks/useAuth';
import axiosClient from '../api/axiosClient';
import { updateUser } from '../store/authSlice';

export default function DashboardLayout({ title }) {
  const { role, user } = useAuth();
  const dispatch = useDispatch();
  const refreshedUserId = useRef(null);

  useEffect(() => {
    if (!user?._id || !user?.department || (typeof user.department === 'object' && user.department.name) || refreshedUserId.current === user._id) return;
    refreshedUserId.current = user._id;
    axiosClient.get('/auth/me')
      .then(({ data }) => {
        const currentUser = data?.data?.user || data?.user;
        if (currentUser) dispatch(updateUser(currentUser));
      })
      .catch((error) => {
        console.error('Could not refresh profile department:', error);
        refreshedUserId.current = null;
      });
  }, [user?._id, user?.department, dispatch]);

  return (
    <div className="flex min-h-screen bg-navy-50">
      <Sidebar role={role} />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar title={title} />
        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

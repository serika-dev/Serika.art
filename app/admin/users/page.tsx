'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { useRouter } from 'next/navigation';
import { Shield, Search, Loader2, Crown, ExternalLink } from 'lucide-react';
import axios from 'axios';
import Link from 'next/link';
import Image from 'next/image';

interface User {
  _id: string;
  username: string;
  email: string;
  avatarUrl?: string;
  rank: 'user' | 'moderator' | 'admin' | 'owner';
  createdAt: string;
}

export default function AdminUsersPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!authLoading && (!user || (user.rank !== 'admin' && user.rank !== 'owner'))) {
      router.push('/');
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    fetchUsers();
  }, [searchQuery]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const response = await axios.get(`/api/admin/users?q=${searchQuery}`);
      if (response.data.success) {
        setUsers(response.data.users);
      }
    } catch (error) {
      console.error('Error fetching users:', error);
    } finally {
      setLoading(false);
    }
  };

  if (authLoading || !user || (user.rank !== 'admin' && user.rank !== 'owner')) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <Loader2 className="animate-spin text-blue-500" size={48} />
      </div>
    );
  }

  const rankColors = {
    user: 'bg-zinc-700 text-zinc-300',
    moderator: 'bg-blue-600 text-white',
    admin: 'bg-red-600 text-white',
    owner: 'bg-gradient-to-r from-yellow-500 to-orange-500 text-white',
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <Shield className="text-red-500" size={36} />
            <div>
              <h1 className="text-4xl font-bold text-white">Admin Panel</h1>
              <p className="text-zinc-400">Manage users and tags</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Link
              href="/admin/tags"
              className="px-4 py-2 bg-zinc-800 text-white rounded-lg hover:bg-zinc-700 transition"
            >
              Manage Tags
            </Link>
          </div>
        </div>
      </div>

      <p className="mb-6 flex flex-wrap items-center gap-1 text-sm text-zinc-400">
        Staff are managed on serika.moe —
        <a
          href="https://serika.moe/admin/staff"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
        >
          https://serika.moe/admin/staff <ExternalLink size={14} />
        </a>
      </p>

      {/* Search */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 mb-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={20} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search users by username or email..."
            className="w-full pl-10 pr-4 py-3 bg-zinc-950 border border-zinc-700 rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-zinc-950 border-b border-zinc-800">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-semibold text-zinc-300">User</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-zinc-300">Email</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-zinc-300">Rank</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-zinc-300">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center">
                    <Loader2 className="animate-spin text-blue-500 mx-auto" size={32} />
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-zinc-500">
                    No users found
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u._id} className="hover:bg-zinc-800/50 transition">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        {u.avatarUrl ? (
                          <Image src={u.avatarUrl} alt={u.username} width={40} height={40} className="w-10 h-10 rounded-full" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold">
                            {u.username[0].toUpperCase()}
                          </div>
                        )}
                        <span className="text-white font-medium">{u.username}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-zinc-400">{u.email}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${rankColors[u.rank]} flex items-center gap-1 w-fit`}>
                        {u.rank === 'owner' && <Crown size={12} />}
                        {u.rank !== 'owner' && u.rank !== 'user' && <Shield size={12} />}
                        {u.rank.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-zinc-400 text-sm">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

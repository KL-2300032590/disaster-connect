import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

// Create axios instance
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  register: (userData) => api.post('/auth/register', userData),
  verifyOTP: (otp) => api.post('/auth/verify-otp', { otp }),
  resendOTP: () => api.post('/auth/resend-otp'),
  getMe: () => api.get('/auth/me'),
  updateProfile: (profileData) => api.put('/auth/profile', profileData),
  logout: () => api.post('/auth/logout'),
};

// Reports API
export const reportsAPI = {
  getReports: (params) => api.get('/reports', { params }),
  getReport: (id) => api.get(`/reports/${id}`),
  createReport: (reportData) => api.post('/reports', reportData),
  updateReportStatus: (id, status, notes) => 
    api.put(`/reports/${id}/status`, { status, notes }),
  voteOnReport: (id, vote) => api.post(`/reports/${id}/vote`, { vote }),
  getUserReports: (userId, params) => 
    api.get(`/reports/user/${userId}`, { params }),
  deleteReport: (id) => api.delete(`/reports/${id}`),
};

// Alerts API
export const alertsAPI = {
  getAlerts: (params) => api.get('/alerts', { params }),
  getAlert: (id) => api.get(`/alerts/${id}`),
  getActiveAlerts: (lat, lng, radius) => 
    api.get('/alerts/active', { params: { lat, lng, radius } }),
  createAlert: (alertData) => api.post('/alerts', alertData),
  updateAlertStatus: (id, status) => 
    api.put(`/alerts/${id}/status`, { status }),
  deleteAlert: (id) => api.delete(`/alerts/${id}`),
};

// Users API
export const usersAPI = {
  getUsers: (params) => api.get('/users', { params }),
  getUser: (id) => api.get(`/users/${id}`),
  getUserReports: (id, params) => api.get(`/users/${id}/reports`, { params }),
  getUserStats: (id) => api.get(`/users/${id}/stats`),
  updateUserStatus: (id, isActive, reason) => 
    api.put(`/users/${id}/status`, { isActive, reason }),
  updateUserReputation: (id, score, reason) => 
    api.put(`/users/${id}/reputation`, { score, reason }),
};

// Analytics API
export const analyticsAPI = {
  getDashboardAnalytics: (params) => 
    api.get('/analytics/dashboard', { params }),
  getReportAnalytics: (params) => 
    api.get('/analytics/reports', { params }),
  getGeospatialAnalytics: (lat, lng, radius) => 
    api.get('/analytics/geospatial', { params: { lat, lng, radius } }),
};

// File upload API
export const uploadAPI = {
  uploadFile: (file, folder = 'reports') => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', folder);
    
    return api.post('/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
};

// Health check
export const healthAPI = {
  check: () => api.get('/health'),
};

export default api;

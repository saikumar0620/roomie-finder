import { api } from "./api";

export const getNotifications = async () => {
  const { data } = await api.get("/notifications");
  return data;
};

export const markAllNotificationsRead = async () => {
  const { data } = await api.post("/notifications/read-all");
  return data;
};

export const markNotificationRead = async (id) => {
  const { data } = await api.patch(`/notifications/${id}/read`);
  return data;
};

export const getSavedSearches = async () => {
  const { data } = await api.get("/saved-searches");
  return data.searches || [];
};

export const createSavedSearch = async (label, filters) => {
  const { data } = await api.post("/saved-searches", { label, filters });
  return data.search;
};

export const deleteSavedSearch = async (id) => {
  const { data } = await api.delete(`/saved-searches/${id}`);
  return data;
};

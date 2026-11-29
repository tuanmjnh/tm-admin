export { }
declare global {
  namespace Models {
    export interface Media {
      _id?: string;
      filename: string; // Original file name
      path: string; // Storage path (URL or local path)
      mimetype: string; // File format (image/png, video/mp4, etc.)
      size: number; // File size in bytes
      type: MediaType; // Quick file classification
      ownerId: string | User; // Uploader ID
      metadata?: { // Optional additional information
        width?: number; // For image/video
        height?: number; // For image/video
        duration?: number; // For video/audio
      };
      isPublic: boolean; // Public or private status
      isDeleted?: boolean;
      history?: Common.IChangeData[] | null;
      createdAt?: number
      updatedAt?: number
      deletedAt?: number
    }
  }
}

const cloudinary = require('cloudinary').v2;

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// Upload file to Cloudinary
const uploadToCloudinary = async (file, folder = 'disaster-connect') => {
  try {
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        {
          resource_type: file.mimetype.startsWith('video/') ? 'video' : 'image',
          folder: folder,
          transformation: file.mimetype.startsWith('image/') ? [
            { width: 1200, height: 1200, crop: 'limit' },
            { quality: 'auto' }
          ] : undefined
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      ).end(file.buffer);
    });

    return result;
  } catch (error) {
    console.error('Cloudinary upload error:', error);
    throw new Error('Failed to upload file to Cloudinary');
  }
};

// Delete file from Cloudinary
const deleteFromCloudinary = async (publicId) => {
  try {
    const result = await cloudinary.uploader.destroy(publicId);
    return result;
  } catch (error) {
    console.error('Cloudinary delete error:', error);
    throw new Error('Failed to delete file from Cloudinary');
  }
};

// Generate thumbnail for video
const generateVideoThumbnail = async (videoUrl, publicId) => {
  try {
    const result = await cloudinary.uploader.upload(videoUrl, {
      resource_type: 'video',
      eager: [
        { width: 300, height: 200, crop: 'fill', format: 'jpg' }
      ],
      public_id: `${publicId}_thumb`
    });

    return result.eager[0].secure_url;
  } catch (error) {
    console.error('Thumbnail generation error:', error);
    throw new Error('Failed to generate video thumbnail');
  }
};

// Get optimized image URL
const getOptimizedImageUrl = (publicId, options = {}) => {
  const {
    width = 800,
    height = 600,
    crop = 'limit',
    quality = 'auto',
    format = 'auto'
  } = options;

  return cloudinary.url(publicId, {
    width,
    height,
    crop,
    quality,
    format
  });
};

module.exports = {
  uploadToCloudinary,
  deleteFromCloudinary,
  generateVideoThumbnail,
  getOptimizedImageUrl
};

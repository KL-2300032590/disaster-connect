const twilio = require('twilio');
const admin = require('firebase-admin');

// Initialize Twilio
const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

// Initialize Firebase Admin (if not already initialized)
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL
    })
  });
}

// Send OTP via SMS
const sendOTP = async (phoneNumber, otp) => {
  try {
    const message = await twilioClient.messages.create({
      body: `Your Disaster Connect verification code is: ${otp}. Valid for 10 minutes.`,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: phoneNumber
    });

    console.log(`OTP sent to ${phoneNumber}: ${message.sid}`);
    return { success: true, messageId: message.sid };
  } catch (error) {
    console.error('Twilio SMS error:', error);
    throw new Error('Failed to send OTP');
  }
};

// Send welcome SMS
const sendWelcomeSMS = async (phoneNumber, userName) => {
  try {
    const message = await twilioClient.messages.create({
      body: `Welcome to Disaster Connect, ${userName}! You can now report disasters and receive alerts. Stay safe!`,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: phoneNumber
    });

    console.log(`Welcome SMS sent to ${phoneNumber}: ${message.sid}`);
    return { success: true, messageId: message.sid };
  } catch (error) {
    console.error('Welcome SMS error:', error);
    throw new Error('Failed to send welcome SMS');
  }
};

// Send alert SMS
const sendAlertSMS = async (phoneNumber, alert) => {
  try {
    const message = await twilioClient.messages.create({
      body: `🚨 DISASTER ALERT: ${alert.title}\n\n${alert.message}\n\nSeverity: ${alert.severity.toUpperCase()}\nType: ${alert.type.toUpperCase()}`,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: phoneNumber
    });

    console.log(`Alert SMS sent to ${phoneNumber}: ${message.sid}`);
    return { success: true, messageId: message.sid };
  } catch (error) {
    console.error('Alert SMS error:', error);
    throw new Error('Failed to send alert SMS');
  }
};

// Send push notification
const sendPushNotification = async (fcmToken, notification) => {
  try {
    const message = {
      token: fcmToken,
      notification: {
        title: notification.title,
        body: notification.body
      },
      data: notification.data || {},
      android: {
        priority: 'high',
        notification: {
          priority: 'high',
          sound: 'default'
        }
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            badge: 1
          }
        }
      }
    };

    const response = await admin.messaging().send(message);
    console.log(`Push notification sent: ${response}`);
    return { success: true, messageId: response };
  } catch (error) {
    console.error('Push notification error:', error);
    throw new Error('Failed to send push notification');
  }
};

// Send bulk push notifications
const sendBulkPushNotifications = async (fcmTokens, notification) => {
  try {
    const message = {
      notification: {
        title: notification.title,
        body: notification.body
      },
      data: notification.data || {},
      android: {
        priority: 'high',
        notification: {
          priority: 'high',
          sound: 'default'
        }
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            badge: 1
          }
        }
      }
    };

    const response = await admin.messaging().sendMulticast({
      ...message,
      tokens: fcmTokens
    });

    console.log(`Bulk push notifications sent: ${response.successCount}/${fcmTokens.length}`);
    return { 
      success: true, 
      successCount: response.successCount,
      failureCount: response.failureCount,
      responses: response.responses
    };
  } catch (error) {
    console.error('Bulk push notification error:', error);
    throw new Error('Failed to send bulk push notifications');
  }
};

// Send email notification (placeholder - implement with your email service)
const sendEmail = async (email, subject, content) => {
  try {
    // TODO: Implement email service (SendGrid, AWS SES, etc.)
    console.log(`Email would be sent to ${email}: ${subject}`);
    return { success: true, messageId: 'email-placeholder' };
  } catch (error) {
    console.error('Email error:', error);
    throw new Error('Failed to send email');
  }
};

// Send alert via multiple channels
const sendAlert = async (recipients, alert) => {
  const results = {
    sms: { success: 0, failed: 0 },
    push: { success: 0, failed: 0 },
    email: { success: 0, failed: 0 }
  };

  const promises = [];

  // Send SMS
  if (alert.delivery.channels.includes('sms')) {
    recipients.forEach(recipient => {
      if (recipient.phone) {
        promises.push(
          sendAlertSMS(recipient.phone, alert)
            .then(() => results.sms.success++)
            .catch(() => results.sms.failed++)
        );
      }
    });
  }

  // Send Push Notifications
  if (alert.delivery.channels.includes('push')) {
    const fcmTokens = recipients
      .filter(r => r.fcmToken)
      .map(r => r.fcmToken);

    if (fcmTokens.length > 0) {
      promises.push(
        sendBulkPushNotifications(fcmTokens, {
          title: alert.title,
          body: alert.message,
          data: {
            alertId: alert._id.toString(),
            type: alert.type,
            severity: alert.severity
          }
        })
        .then(response => {
          results.push.success = response.successCount;
          results.push.failed = response.failureCount;
        })
        .catch(() => results.push.failed += fcmTokens.length)
      );
    }
  }

  // Send Email
  if (alert.delivery.channels.includes('email')) {
    recipients.forEach(recipient => {
      if (recipient.email) {
        promises.push(
          sendEmail(recipient.email, alert.title, alert.message)
            .then(() => results.email.success++)
            .catch(() => results.email.failed++)
        );
      }
    });
  }

  await Promise.allSettled(promises);
  return results;
};

module.exports = {
  sendOTP,
  sendWelcomeSMS,
  sendAlertSMS,
  sendPushNotification,
  sendBulkPushNotifications,
  sendEmail,
  sendAlert
};

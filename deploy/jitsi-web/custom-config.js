// Keep moderator-triggered Jitsi transcription available for CloudMeet minutes.
config.transcription = {
  ...(config.transcription || {}),
  enabled: true,
};

// Match XMPP_AUTH_DOMAIN so lib-jitsi-meet recognizes Jigasi/Jicofo presence
// extensions (including transcription-status) from the internal hidden domain.
config.hiddenDomain = 'auth.meet.jitsi';

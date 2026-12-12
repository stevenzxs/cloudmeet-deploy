// Keep moderator-triggered Jitsi transcription available for CloudMeet minutes.
config.transcription = {
  ...(config.transcription || {}),
  enabled: true,
};

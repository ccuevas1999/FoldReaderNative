package com.example

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool

/** Existing sound2 sample; sonification only, never requests audio focus. */
class PageTurnEffect(context: Context) {
    private val pool = SoundPool.Builder().setMaxStreams(1)
        .setAudioAttributes(AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build()
    @Volatile private var ready = false
    private var sample = 0
    init {
        pool.setOnLoadCompleteListener { _, id, status -> if (id == sample && status == 0) ready = true }
        try { context.assets.openFd("sound2.ogg").use { sample = pool.load(it, 1) } } catch (_: Exception) {}
    }
    fun play() { if (ready) pool.play(sample, .19f, .19f, 1, 0, 1f) }
    fun close() { pool.release() }
}

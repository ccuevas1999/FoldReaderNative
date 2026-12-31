package com.example
import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import java.util.concurrent.ConcurrentHashMap
/** Two independent local foley samples; never requests media audio focus. */
class PageTurnEffect(context: Context) {
    private val pool = SoundPool.Builder().setMaxStreams(2)
        .setAudioAttributes(AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build()
    private val ready = ConcurrentHashMap.newKeySet<Int>()
    @Volatile private var volume = 1f
    private var pageSample = 0
    private var coverSample = 0
    init {
        pool.setOnLoadCompleteListener { _, id, status -> if (status == 0) ready.add(id) }
        try { context.assets.openFd("sound2.ogg").use { pageSample = pool.load(it, 1) } } catch (_: Exception) {}
        try { context.assets.openFd("book-open.wav").use { coverSample = pool.load(it, 1) } } catch (_: Exception) {}
    }
    fun setVolume(percent: Int) { volume = percent.coerceIn(0, 100) / 100f }
    private fun playSample(sample: Int) {
        val gain = .57f * volume // 100% equals the previous version's level
        if (gain > 0f && ready.contains(sample)) pool.play(sample, gain, gain, 1, 0, 1f)
    }
    fun play() = playSample(pageSample)
    fun cover() = playSample(coverSample)
    fun close() { pool.release() }
}

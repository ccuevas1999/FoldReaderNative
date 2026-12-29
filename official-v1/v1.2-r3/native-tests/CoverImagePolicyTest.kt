package com.example

import okhttp3.HttpUrl
import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress

class CoverImagePolicyTest {
    @Test fun preferOriginalImageToThumbnail() {
        val original="https://publisher.example/cover-large.jpg"
        val link=HttpUrl.Builder().scheme("https").host("www.google.com").addPathSegment("imgres")
            .addQueryParameter("imgurl",original).build().toString()
        val choices=CoverImagePolicy.candidates(link,"https://encrypted-tbn0.gstatic.com/images?q=tbn:thumbnail",null)
        assertEquals(original,choices.first())
        assertEquals(2,choices.size)
    }
    @Test fun rejectUnsafeUrls() {
        for(raw in listOf("http://example.com/image.jpg","file:///sdcard/test.jpg",
            "content://private/image","https://appassets.androidplatform.net/assets/fold_reader.html",
            "https://localhost/test","https://127.0.0.1/test","https://[::1]/test","https://user:pass@example.com/a","https://example.com:8080/a")) {
            assertNull(raw,CoverImagePolicy.imageUrl(raw))
        }
        assertNotNull(CoverImagePolicy.imageUrl("https://publisher.example/image.png"))
        assertNull(CoverImagePolicy.googleOriginal("https://other.example/?imgurl=https://publisher.example/image.png"))
    }
    @Test fun rejectPrivateAndLocalAddresses() {
        for(ip in listOf("127.0.0.1","10.0.0.5","192.168.1.1","169.254.169.254","100.64.5.6","::1","fc00::1","fe80::1"))
            assertFalse(ip,CoverImagePolicy.publicAddress(InetAddress.getByName(ip)))
        assertTrue(CoverImagePolicy.publicAddress(InetAddress.getByName("8.8.8.8")))
    }
}

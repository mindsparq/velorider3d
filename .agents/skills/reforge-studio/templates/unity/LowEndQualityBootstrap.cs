// ReForge Studio — Unity 6 URP low-end quality bootstrap.
// Put in Assets/Scripts/. Requires Quality levels named "Low", "Medium", "High" (each with its own URP asset).
// Picks a starting tier from hardware once; player choice (PlayerPrefs) always wins afterwards.
using UnityEngine;

public static class LowEndQualityBootstrap
{
    const string PrefKey = "reforge.quality";

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
    static void Init()
    {
        int level = PlayerPrefs.HasKey(PrefKey) ? PlayerPrefs.GetInt(PrefKey) : DetectTier();
        level = Mathf.Clamp(level, 0, QualitySettings.names.Length - 1);
        QualitySettings.SetQualityLevel(level, applyExpensiveChanges: true);
        Application.targetFrameRate = 60;
        Debug.Log($"[ReForge] Quality={QualitySettings.names[level]} GPU={SystemInfo.graphicsDeviceName} " +
                  $"VRAM={SystemInfo.graphicsMemorySize}MB RAM={SystemInfo.systemMemorySize}MB");
    }

    // 0 = Low, 1 = Medium, 2 = High. Heuristic only — always let the player override.
    static int DetectTier()
    {
        int vram = SystemInfo.graphicsMemorySize;
        int ram = SystemInfo.systemMemorySize;
        string gpu = SystemInfo.graphicsDeviceName.ToLowerInvariant();
        bool integrated = gpu.Contains("intel") || gpu.Contains("uhd") || gpu.Contains("iris")
                          || gpu.Contains("vega") || gpu.Contains("radeon(tm) graphics");
        if (integrated || vram < 2048 || ram < 8000) return 0;
        if (vram < 6144 || ram < 16000) return 1;
        return 2;
    }

    public static void SetByPlayer(int level)
    {
        PlayerPrefs.SetInt(PrefKey, level);
        QualitySettings.SetQualityLevel(level, true);
    }
}

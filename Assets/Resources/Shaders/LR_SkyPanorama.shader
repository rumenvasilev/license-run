// Licence Run — Apache License 2.0. Equirectangular HDR sky for the skybox and reflection probe.
Shader "LicenceRun/SkyPanorama"
{
    Properties { _MainTex ("Panorama (HDR)", 2D) = "grey" {} _Exposure ("Exposure", Float) = 1 _Rotation ("Rotation", Float) = 0 }
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off ZWrite Off
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            sampler2D _MainTex; half _Exposure; float _Rotation;
            struct v2f { float4 pos : SV_POSITION; float3 dir : TEXCOORD0; };
            v2f vert (float4 v : POSITION) { v2f o; o.pos = UnityObjectToClipPos(v); o.dir = v.xyz; return o; }
            half4 frag (v2f i) : SV_Target
            {
                float3 d = normalize(i.dir);
                float lon = atan2(d.x, d.z) + _Rotation;
                float lat = asin(clamp(d.y, -1, 1));
                float2 uv = float2(0.5 + lon / (2 * UNITY_PI), 0.5 + lat / UNITY_PI);
                half3 c = tex2Dlod(_MainTex, float4(uv, 0, 0)).rgb * _Exposure;
                return half4(c, 1);
            }
            ENDCG
        }
    }
}

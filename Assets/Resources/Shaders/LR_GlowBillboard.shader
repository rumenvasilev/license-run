// Licence Run — Apache License 2.0. Camera-facing additive glow (head and tail lights).
Shader "LicenceRun/GlowBillboard"
{
    Properties { _MainTex ("Texture", 2D) = "white" {} _Color ("Color", Color) = (1,1,1,1) }
    SubShader
    {
        Tags { "RenderType"="Transparent" "Queue"="Transparent" "IgnoreProjector"="True" "DisableBatching"="True" }
        Blend One One ZWrite Off Cull Off
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            sampler2D _MainTex; fixed4 _Color;
            struct a2v { float4 vertex : POSITION; float2 uv : TEXCOORD0; };
            struct v2f { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; };
            v2f vert (a2v v)
            {
                v2f o;
                float3 c = UnityObjectToViewPos(float3(0, 0, 0));
                float sx = length(float3(unity_ObjectToWorld[0].x, unity_ObjectToWorld[1].x, unity_ObjectToWorld[2].x));
                float sy = length(float3(unity_ObjectToWorld[0].y, unity_ObjectToWorld[1].y, unity_ObjectToWorld[2].y));
                float3 p = c + float3(v.vertex.x * sx, v.vertex.y * sy, 0);
                o.pos = mul(UNITY_MATRIX_P, float4(p, 1));
                o.uv = v.uv;
                return o;
            }
            fixed4 frag (v2f i) : SV_Target { fixed4 t = tex2D(_MainTex, i.uv) * _Color; return fixed4(t.rgb * t.a, 0); }
            ENDCG
        }
    }
}

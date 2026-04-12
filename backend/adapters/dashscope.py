"""
DashScope (通义千问) 视频理解适配器
"""
import os
import json
import base64
from typing import List
from models import RecognitionResult


class DashScopeAdapter:
    """通义千问视频理解 API 适配器"""
    
    BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions"
    
    def __init__(self, api_key: str = None, proxy: str = None):
        self.api_key = api_key or os.environ.get('DASHSCOPE_API_KEY', '')
        self.proxy = proxy
        self.headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }
    
    def is_configured(self) -> bool:
        """检查是否已配置"""
        return bool(self.api_key)
    
    def analyze_frames(self, frame_paths: List[str], video_url: str = None, frame_timestamps: List[float] = None) -> RecognitionResult:
        """
        分析视频帧
        
        Args:
            frame_paths: 帧图片路径列表
            video_url: 视频URL（可选）
            frame_timestamps: 帧对应的时间戳列表
            
        Returns:
            RecognitionResult: 识别结果
        """
        if not self.api_key:
            return RecognitionResult(summary="未配置 DASHSCOPE_API_KEY")
        
        # 准备图片内容
        image_contents = []
        for frame_path in frame_paths[:4]:  # 最多4帧
            if os.path.exists(frame_path):
                with open(frame_path, 'rb') as f:
                    img_data = base64.b64encode(f.read()).decode('utf-8')
                image_contents.append({
                    "type": "image_url",
                    "image_url": {"url": f"data:image/jpeg;base64,{img_data}"}
                })
        
        if not image_contents:
            return RecognitionResult(summary="没有可用的视频帧")
        
        # 生成帧时间信息
        frame_info = ""
        if frame_timestamps:
            frame_list = []
            for i, ts in enumerate(frame_timestamps[:4]):
                mins = int(ts // 60)
                secs = ts % 60
                frame_list.append(f"帧{i+1} @ {mins:02d}:{secs:05.2f}")
            frame_info = f"\n帧时间戳：{', '.join(frame_list)}"
        
        system_prompt = f"""你是一个专业的视频内容分析专家。
请分析这些视频帧图片（按时间顺序），用JSON格式返回分析结果：
{{
  "summary": "视频内容摘要（100-200字，要求包含3-5个相关的emoji表情）",
  "tags": ["标签1", "标签2", "标签3"],
  "categories": ["分类"],
  "entities": [{{"type": "类型", "name": "名称"}}],
  "scenes": [{{"time": "0:00-0:03", "description": "该时间段的场景描述（包含emoji）"}}],
  "confidence": 0.8
}}
要求：
1. summary 摘要必须包含3-5个emoji表情，例如：🏋️💪🔥 等
2. scenes 中的 time 字段使用精确的非重叠时间窗口
3. 每个场景描述只针对该时间段的内容
4. 如果无法分析，返回默认JSON格式{frame_info}"""
        
        payload = {
            "model": "qwen-vl-plus",
            "messages": [
                {"role": "system", "content": system_prompt},
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": "请分析这段视频的内容："},
                        *image_contents
                    ]
                }
            ],
            "max_tokens": 1500,
            "temperature": 0.7
        }
        
        proxies = None
        if self.proxy:
            proxies = {"https": self.proxy}
        
        try:
            import requests
            response = requests.post(
                self.BASE_URL,
                headers=self.headers,
                json=payload,
                timeout=120,
                proxies=proxies
            )
            
            if response.status_code == 200:
                response_text = response.json()['choices'][0]['message']['content']
                return self._parse_result(response_text, len(frame_paths))
            else:
                return RecognitionResult(summary=f"API 调用失败: {response.status_code}")
                
        except Exception as e:
            return RecognitionResult(summary=f"分析失败: {str(e)}")
    
    def _parse_result(self, response_text: str, frames_count: int) -> RecognitionResult:
        """解析 AI 返回结果"""
        try:
            json_start = response_text.find('{')
            json_end = response_text.rfind('}') + 1
            if json_start >= 0 and json_end > json_start:
                json_str = response_text[json_start:json_end]
                data = json.loads(json_str)
                
                return RecognitionResult(
                    summary=data.get('summary', ''),
                    tags=data.get('tags', []),
                    categories=data.get('categories', []),
                    scenes=data.get('scenes', []),
                    entities=data.get('entities', []),
                    confidence=float(data.get('confidence', 0.8)),
                    model='qwen-vl-plus',
                    frames_analyzed=frames_count,
                )
        except Exception:
            pass
        
        return RecognitionResult(
            summary=response_text[:500] if response_text else "分析失败",
            frames_analyzed=frames_count,
            model='qwen-vl-plus',
        )
    
    def generate_commentary(
        self,
        result: RecognitionResult,
        platform: str = "douyin"
    ) -> str:
        """调用 AI 模型生成平台风格的解说词"""
        platform_styles = {
            "kuaishou": {
                "name": "快手",
                "style": "接地气、口语化、简洁有力、情感充沛，适合普通大众",
                "examples": "老铁们、双击666、必须给我冲、这波操作太秀了"
            },
            "douyin": {
                "name": "抖音",
                "style": "时尚、年轻化、节奏快、热门梗多，适合年轻人",
                "examples": "姐妹们、绝绝子、泰酷辣、这也太绝了吧"
            },
            "xiaohongshu": {
                "name": "小红书",
                "style": "精致、生活方式、有调性、干货实用，适合都市女性",
                "examples": "姐妹们快码住、亲测有效、绝绝子、建议收藏"
            },
            "bilibili": {
                "name": "B站",
                "style": "梗多、弹幕文化、认真中带皮、知识性强，适合年轻人",
                "examples": "前方高能、妙啊、格局打开、弹幕护体"
            },
            "youtube": {
                "name": "YouTube",
                "style": "国际化、专业、叙事完整、适合全球观众",
                "examples": "Ladies and gentlemen, In this video, Don't forget to subscribe"
            }
        }
        
        info = platform_styles.get(platform, platform_styles["douyin"])
        
        # 构建提示词
        summary_text = result.summary if result.summary else "视频内容未能识别"
        tags_text = ", ".join(result.tags[:5]) if result.tags else "无标签"
        scenes_text = "\n".join([f"{s.get('time', '')}: {s.get('description', '')}" for s in result.scenes[:5]]) if result.scenes else "无场景信息"
        
        user_prompt = f"""根据以下视频分析结果，为{info['name']}平台生成一段吸引人的解说词。

视频内容摘要：
{summary_text}

视频标签：{tags_text}

视频场景：
{scenes_text}

要求：
1. 语言风格：{info['style']}
2. 开头可以使用：{info['examples']}等口头禅
3. 长度控制在50-100字之间
4. 必须包含2-3个emoji表情
5. 不要重复视频摘要的原话，要重新组织语言，使其更具吸引力
6. 只返回解说词，不要其他说明"""

        payload = {
            "model": "qwen-plus",
            "messages": [
                {"role": "system", "content": f"你是一个专业的{info['name']}平台内容创作者，擅长生成吸引人的视频解说词。"},
                {"role": "user", "content": user_prompt}
            ],
            "max_tokens": 300,
            "temperature": 0.8
        }
        
        proxies = None
        if self.proxy:
            proxies = {"https": self.proxy}
        
        try:
            import requests
            response = requests.post(
                self.BASE_URL,
                headers=self.headers,
                json=payload,
                timeout=30,
                proxies=proxies
            )
            
            if response.status_code == 200:
                commentary = response.json()['choices'][0]['message']['content']
                return commentary.strip()
            else:
                return f"解说词生成失败，请稍后重试。"
        except Exception as e:
            return f"解说词生成出错: {str(e)}"
